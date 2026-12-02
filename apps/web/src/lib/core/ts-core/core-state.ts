// Everything one core instance holds: the open document, its history, the revision and what was
// last saved. Request handlers read and change it; nothing outside the worker sees it (CR-02.3).
import type {
  Detail,
  Diagram,
  EventPayload,
  EventType,
  Id,
  IndexEntry,
  IssueList,
  Rect,
  RenderData,
} from "@dbtablesketch/core-protocol";

import { CoreFailure } from "./core-failure";
import type { CoreJob } from "./core-job";
import { collectObjectIds } from "./document-lookup";
import { defaultViewOptions, indexEntryFor, type ViewOptions } from "./geometry";
import { History } from "./history";
import { newUuidV7 } from "./ids";
import type { ParsedImport } from "./import/importer";
import { objectsInRect, RenderContext, renderObjects } from "./render-data";
import { validateDocument } from "./validation";

export type CoreOptions = {
  /** The app version written to `meta.app_version` of new and changed diagrams. */
  appVersion: string;
  /** The clock for `meta` timestamps; tests pass a fixed one. */
  now: () => Date;
};

export type OpenDocument = {
  document: Diagram;
  /** A file from a newer format_version: view, search and export only (CR-06.3). */
  readOnly: boolean;
};

/** What is on screen, from the last `viewport.set`; the core keeps pushing changes inside it. */
export type Viewport = { rect: Rect; zoom: number; detail: Detail };

const noIssues: IssueList = { errors: [], warnings: [] };

export class CoreState {
  open: OpenDocument | null = null;
  revision = 0;
  savedRevision = 0;
  viewport: Viewport | null = null;
  /** View options from `view.set`, kept across `new` and `open` (CO-12.3). */
  view: ViewOptions = defaultViewOptions;
  issues: IssueList = noIssues;
  readonly history = new History();
  /** Parsed imports waiting for `import.apply` or `import.discard`, by import id. */
  readonly imports = new Map<string, ParsedImport>();
  /** Running jobs (imports), by job id, so `cancel` can stop them. */
  readonly jobs = new Map<string, CoreJob>();
  /** Counts the sessions: `new`, `open` and `close` each start one, so a running job can tell. */
  sessionNumber = 0;
  private lastDirty = { dirty: false, since_revision: 0 };

  constructor(
    readonly options: CoreOptions,
    private readonly emit: <Type extends EventType>(
      event: Type,
      payload: EventPayload<Type>,
    ) => void,
  ) {}

  /** A new UUIDv7 from the core's clock. */
  readonly makeId = (): Id => newUuidV7(this.options.now().getTime());

  /** The open document; fails with `no_document` when there is none. */
  requireDocument(): OpenDocument {
    if (!this.open) {
      throw new CoreFailure("no_document", "No diagram is open: send new or open first");
    }
    return this.open;
  }

  /** The open document for a request that changes or saves it; read-only files refuse. */
  requireEditableDocument(requestType: string): Diagram {
    const open = this.requireDocument();
    if (open.readOnly) {
      throw new CoreFailure(
        "unsupported",
        `The diagram is open read-only because it comes from a newer version of DBTableSketch, so ${requestType} is not available`,
      );
    }
    return open.document;
  }

  /** Starts a session on a document (or none): revision 0, empty history, nothing to save. */
  replaceDocument(open: OpenDocument | null): void {
    this.open = open;
    this.sessionNumber += 1;
    this.revision = 0;
    this.savedRevision = 0;
    this.viewport = null;
    this.history.clear();
    this.imports.clear();
    this.emit("history", this.history.status());
    this.announceDirty(true);
    this.issues = open ? validateDocument(open.document) : noIssues;
    this.emit("issues", this.issues);
  }

  /**
   * Counts one applied change: new revision, `meta` stamped, events announced. Returns whether
   * the issues changed (`issues_changed` in the `apply` result).
   */
  commitChange(touched: Iterable<Id>, schemaChanged: boolean): boolean {
    const document = this.requireDocument().document;
    this.revision += 1;
    document.meta.updated_at = this.options.now().toISOString();
    document.meta.app_version = this.options.appVersion;
    this.announceChange(document, touched, schemaChanged);
    this.emit("history", this.history.status());
    this.announceDirty(false);
    return this.announceIssues(document);
  }

  private announceIssues(document: Diagram): boolean {
    const issues = validateDocument(document);
    if (JSON.stringify(issues) === JSON.stringify(this.issues)) {
      return false;
    }
    this.issues = issues;
    this.emit("issues", issues);
    return true;
  }

  /** Render data of the touched objects that are on screen (`changed.upserted`). */
  private visibleRenderData(document: Diagram, ids: Id[]): RenderData[] {
    if (!this.viewport) {
      return [];
    }
    const visible = objectsInRect(document, this.viewport.rect, this.view);
    const touchedVisible = new Set(ids.filter((id) => visible.has(id)));
    // A relationship on screen is drawn from its tables, so a touched one brings them along.
    for (const relationship of document.schema.relationships) {
      if (ids.includes(relationship.id)) {
        for (const tableId of [relationship.from.table_id, relationship.to.table_id]) {
          if (visible.has(tableId)) {
            touchedVisible.add(tableId);
          }
        }
      }
    }
    return renderObjects(
      new RenderContext(document, this.view),
      touchedVisible,
      this.viewport.detail,
      true,
    );
  }

  announceProgress(progress: EventPayload<"progress">): void {
    this.emit("progress", progress);
  }

  markSaved(): void {
    this.savedRevision = this.revision;
    this.announceDirty(false);
  }

  private announceChange(document: Diagram, touched: Iterable<Id>, schemaChanged: boolean): void {
    const ids = [...new Set(touched)];
    const existing = collectObjectIds(document);
    const index: IndexEntry[] = [];
    for (const id of ids) {
      const entry = existing.has(id) ? indexEntryFor(document, id, this.view) : null;
      if (entry) {
        index.push(entry);
      }
    }
    // Groups go last, in the diagram's order of groups, so a reorder (`group.move`, which
    // touches every group) reaches the UI's index (GR-10.1).
    const groupOrder = new Map(
      document.schema.groups.map((group, position) => [group.id, position]),
    );
    const groupEntries = index
      .filter((entry) => entry.kind === "group")
      .sort((first, second) => groupOrder.get(first.id)! - groupOrder.get(second.id)!);
    index.splice(
      0,
      index.length,
      ...index.filter((entry) => entry.kind !== "group"),
      ...groupEntries,
    );
    const tables = document.schema.tables;
    this.emit("changed", {
      revision: this.revision,
      ids,
      upserted: this.visibleRenderData(document, ids),
      index,
      removed: ids.filter((id) => !existing.has(id)),
      schema_changed: schemaChanged,
      ...(schemaChanged
        ? {
            counts: {
              tables: tables.length,
              columns: tables.reduce((sum, table) => sum + table.columns.length, 0),
              relationships: document.schema.relationships.length,
            },
          }
        : {}),
    });
  }

  private announceDirty(always: boolean): void {
    const dirty = {
      dirty: this.revision !== this.savedRevision,
      since_revision: this.savedRevision,
    };
    if (
      always ||
      dirty.dirty !== this.lastDirty.dirty ||
      dirty.since_revision !== this.lastDirty.since_revision
    ) {
      this.lastDirty = dirty;
      this.emit("dirty", dirty);
    }
  }
}
