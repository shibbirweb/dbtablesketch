//! Everything one core instance holds (`core-state.ts` in the TypeScript core): the open
//! document, the revision and what was last saved, and the events a request announces while it
//! runs. Request handlers read and change it; nothing outside the core sees it.

mod events;
mod requests;

#[cfg(feature = "import")]
use std::collections::BTreeMap;
use std::collections::HashSet;

use serde::Serialize;
use serde_json::{Value, json};

use crate::core::CoreEnvironment;
use crate::document_lookup::collect_object_ids;
use crate::editing::History;
use crate::geometry::{IndexEntry, IndexEntryKind, ViewOptions, index_entry_for};
#[cfg(feature = "import")]
use crate::import::ParsedImport;
use crate::jobs::RunningJob;
use crate::model::{Diagram, Id};
use crate::protocol::{CoreFailure, ErrorCode, event_message};
use crate::rendering::{Detail, Rect, RenderContext, RenderData, objects_in_rect, render_objects};
use crate::validation::{IssueList, validate_document};

pub use events::{DirtyStatus, HistoryStatus};
pub use requests::SESSION_REQUESTS;
#[cfg(feature = "import")]
pub(crate) use requests::new_session_diagram;

/// The open document.
#[derive(Debug, Clone, PartialEq)]
pub struct OpenDocument {
    /// The diagram itself.
    pub diagram: Diagram,
    /// A file from a newer `format_version`: view, search and export only (CR-06.3).
    pub is_read_only: bool,
}

/// What is on screen, from the last `viewport.set`; the core keeps pushing changes inside it.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Viewport {
    /// The rectangle the UI asked for, its margin included.
    pub rect: Rect,
    /// The zoom, above 0.
    pub zoom: f64,
    /// The level of detail `changed.upserted` renders at.
    pub detail: Detail,
}

/// The state of one core: the open document and its revisions.
#[derive(Debug)]
pub struct CoreState {
    /// The open document, if any.
    pub open: Option<OpenDocument>,
    /// The document revision: 0 after `new` and `open`, one more per applied change.
    pub revision: u64,
    /// The revision last saved by `serialize`.
    pub saved_revision: u64,
    /// The app version written to `meta.app_version` of new and changed diagrams.
    pub app_version: String,
    /// The undo and redo stacks of the open document.
    pub history: History,
    /// The viewport subscription from the last `viewport.set`, ended by `new`, `open` and
    /// `close`.
    pub viewport: Option<Viewport>,
    /// View options from `view.set`, kept across `new` and `open` (CO-12.3).
    pub view: ViewOptions,
    /// The issues last announced (`issues`), which `validate` answers with.
    pub issues: IssueList,
    /// One more on every `new`, `open` and `close`, so a job can tell its diagram was replaced.
    pub session_number: u64,
    /// Running jobs, oldest first; `run_pending_work` advances the first.
    pub jobs: Vec<RunningJob>,
    /// The job the request being handled started, until the dispatcher takes it.
    pub(crate) started_job: Option<RunningJob>,
    /// Parsed imports waiting for `import.apply` or `import.discard`, by import id.
    #[cfg(feature = "import")]
    pub imports: BTreeMap<Id, ParsedImport>,
    last_dirty: DirtyStatus,
    pending_events: Vec<Value>,
}

impl CoreState {
    /// A core with no document open.
    pub fn new(app_version: impl Into<String>) -> Self {
        Self {
            open: None,
            revision: 0,
            saved_revision: 0,
            app_version: app_version.into(),
            history: History::new(),
            viewport: None,
            view: ViewOptions::default(),
            issues: IssueList::default(),
            session_number: 0,
            jobs: Vec::new(),
            started_job: None,
            #[cfg(feature = "import")]
            imports: BTreeMap::new(),
            last_dirty: DirtyStatus {
                dirty: false,
                since_revision: 0,
            },
            pending_events: Vec::new(),
        }
    }

    /// The open document; fails with `no_document` when there is none.
    pub fn require_document(&self) -> Result<&OpenDocument, CoreFailure> {
        self.open.as_ref().ok_or_else(|| {
            CoreFailure::new(
                ErrorCode::NoDocument,
                "No diagram is open: send new or open first",
            )
        })
    }

    /// The open document for a request that changes or saves it; read-only files refuse with
    /// `unsupported`.
    pub fn require_editable_document(&self, request_type: &str) -> Result<&Diagram, CoreFailure> {
        let open = self.require_document()?;
        if open.is_read_only {
            return Err(CoreFailure::new(
                ErrorCode::Unsupported,
                format!(
                    "The diagram is open read-only because it comes from a newer version of DBTableSketch, so {request_type} is not available"
                ),
            ));
        }
        Ok(&open.diagram)
    }

    /// The open document for a request that changes it, to change; read-only files refuse with
    /// `unsupported`.
    pub fn require_editable_document_mut(
        &mut self,
        request_type: &str,
    ) -> Result<&mut Diagram, CoreFailure> {
        self.require_editable_document(request_type)?;
        let open = self.open.as_mut().ok_or_else(|| {
            CoreFailure::new(
                ErrorCode::NoDocument,
                "No diagram is open: send new or open first",
            )
        })?;
        Ok(&mut open.diagram)
    }

    /// Starts a session on a document (or none): revision 0, empty history, nothing to save, no
    /// parsed imports, running jobs stopped, and `history`, `dirty` and the document's `issues`
    /// announced.
    pub fn replace_document(&mut self, open: Option<OpenDocument>) {
        self.open = open;
        self.session_number += 1;
        #[cfg(feature = "import")]
        self.imports.clear();
        self.revision = 0;
        self.saved_revision = 0;
        self.viewport = None;
        self.history.clear();
        let history_status = self.history.status();
        self.emit("history", &history_status);
        self.announce_dirty(true);
        self.issues = self
            .open
            .as_ref()
            .map(|open| validate_document(&open.diagram))
            .unwrap_or_default();
        let issues = self.issues.clone();
        self.emit("issues", &issues);
    }

    /// Counts one applied change (`commitChange`): a new revision, `meta` stamped, and
    /// `changed`, `history`, `dirty` and, when they changed, `issues` announced. Returns whether
    /// the issues changed (the `apply` result's `issues_changed`).
    pub fn commit_change(
        &mut self,
        touched: &[Id],
        schema_changed: bool,
        environment: &mut dyn CoreEnvironment,
    ) -> bool {
        let Some(open) = self.open.as_mut() else {
            return false;
        };
        self.revision += 1;
        open.diagram.meta.updated_at = environment.now_text();
        open.diagram.meta.app_version.clone_from(&self.app_version);
        self.announce_change(touched, schema_changed);
        let history_status = self.history.status();
        self.emit("history", &history_status);
        self.announce_dirty(false);
        self.announce_issues()
    }

    /// Validates the open document and announces `issues` when they differ from the last ones;
    /// returns whether they did.
    fn announce_issues(&mut self) -> bool {
        let Some(open) = self.open.as_ref() else {
            return false;
        };
        let issues = validate_document(&open.diagram);
        if issues == self.issues {
            return false;
        }
        self.emit("issues", &issues);
        self.issues = issues;
        true
    }

    /// Render data of the touched objects that are on screen (`changed.upserted`): the touched
    /// tables, groups and notes in the viewport's rectangle, and the on-screen tables of touched
    /// relationships, since a line is drawn from its tables; with the relationships touching
    /// them and stubs for their far ends. Empty without a viewport.
    fn visible_render_data(&self, document: &Diagram, touched: &[Id]) -> Vec<RenderData> {
        let Some(viewport) = self.viewport else {
            return Vec::new();
        };
        let visible = objects_in_rect(document, &viewport.rect, self.view);
        let touched_ids: HashSet<&str> = touched.iter().map(Id::as_str).collect();
        let mut touched_visible: HashSet<&str> = touched_ids
            .iter()
            .copied()
            .filter(|id| visible.contains(id))
            .collect();
        for relationship in &document.schema.relationships {
            if touched_ids.contains(relationship.id.as_str()) {
                for table_id in [&relationship.from.table_id, &relationship.to.table_id] {
                    if visible.contains(table_id.as_str()) {
                        touched_visible.insert(table_id.as_str());
                    }
                }
            }
        }
        let context = RenderContext::new(document, self.view);
        render_objects(&context, &touched_visible, viewport.detail, true)
    }

    /// The `changed` event: the touched ids, the render data of those on screen, the index
    /// entries of the touched tables, groups and notes (groups last, in the diagram's order of
    /// groups, GR-10.1), the ids that no longer exist and, for a schema change, the counts.
    fn announce_change(&mut self, touched: &[Id], schema_changed: bool) {
        let Some(open) = self.open.as_ref() else {
            return;
        };
        let document = &open.diagram;
        let existing = collect_object_ids(document);
        let mut index: Vec<IndexEntry> = touched
            .iter()
            .filter(|id| existing.contains_key(id.as_str()))
            .filter_map(|id| index_entry_for(document, id, self.view))
            .collect();
        let group_position = |id: &str| {
            document
                .schema
                .groups
                .iter()
                .position(|group| group.id == id)
                .unwrap_or(usize::MAX)
        };
        let (mut groups, mut others): (Vec<IndexEntry>, Vec<IndexEntry>) = index
            .drain(..)
            .partition(|entry| entry.kind == IndexEntryKind::Group);
        groups.sort_by_key(|entry| group_position(&entry.id));
        others.extend(groups);
        let removed: Vec<&Id> = touched
            .iter()
            .filter(|id| !existing.contains_key(id.as_str()))
            .collect();
        let mut payload = json!({
            "revision": self.revision,
            "ids": touched,
            "upserted": self.visible_render_data(document, touched),
            "index": others,
            "removed": removed,
            "schema_changed": schema_changed,
        });
        if schema_changed {
            let tables = &document.schema.tables;
            payload["counts"] = json!({
                "tables": tables.len(),
                "columns": tables.iter().map(|table| table.columns.len()).sum::<usize>(),
                "relationships": document.schema.relationships.len(),
            });
        }
        self.emit("changed", &payload);
    }

    /// Marks the current revision as saved, so `dirty` clears.
    pub fn mark_saved(&mut self) {
        self.saved_revision = self.revision;
        self.announce_dirty(false);
    }

    /// Queues an event; the dispatcher sends queued events before the request's response.
    pub fn emit(&mut self, event: &str, payload: &impl Serialize) {
        let payload = serde_json::to_value(payload).unwrap_or(Value::Null);
        self.pending_events
            .push(event_message(event, self.revision, payload));
    }

    /// The queued events, in the order they were announced, leaving none queued.
    pub fn take_events(&mut self) -> Vec<Value> {
        std::mem::take(&mut self.pending_events)
    }

    /// Announces `dirty` when it changed, or always (a new session).
    fn announce_dirty(&mut self, always: bool) {
        let dirty = DirtyStatus {
            dirty: self.revision != self.saved_revision,
            since_revision: self.saved_revision,
        };
        if always || dirty != self.last_dirty {
            self.last_dirty = dirty;
            self.emit("dirty", &dirty);
        }
    }
}
