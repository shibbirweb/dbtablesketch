//! Everything one core instance holds (`core-state.ts` in the TypeScript core): the open
//! document, the revision and what was last saved, and the events a request announces while it
//! runs. Request handlers read and change it; nothing outside the core sees it.

mod events;
mod requests;

use serde::Serialize;
use serde_json::Value;

use crate::model::Diagram;
use crate::protocol::{CoreFailure, ErrorCode, event_message};

pub use events::{DirtyStatus, HistoryStatus};
pub use requests::SESSION_REQUESTS;

/// The open document.
#[derive(Debug, Clone, PartialEq)]
pub struct OpenDocument {
    /// The diagram itself.
    pub diagram: Diagram,
    /// A file from a newer `format_version`: view, search and export only (CR-06.3).
    pub is_read_only: bool,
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

    /// Starts a session on a document (or none): revision 0, empty history, nothing to save, and
    /// `history` and `dirty` announced.
    pub fn replace_document(&mut self, open: Option<OpenDocument>) {
        self.open = open;
        self.revision = 0;
        self.saved_revision = 0;
        self.emit("history", &HistoryStatus::empty());
        self.announce_dirty(true);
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
