// Everything one core instance holds: the open document, its history, the revision and what was
// last saved. Request handlers read and change it; nothing outside the worker sees it (CR-02.3).
import type {
  Diagram,
  EventPayload,
  EventType,
  Id,
  IndexEntry,
} from "@dbtablesketch/core-protocol";

import { CoreFailure } from "./core-failure";
import { collectObjectIds } from "./document-lookup";
import { indexEntryFor } from "./geometry";
import { History } from "./history";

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

export class CoreState {
  open: OpenDocument | null = null;
  revision = 0;
  savedRevision = 0;
  readonly history = new History();
  private lastDirty = { dirty: false, since_revision: 0 };

  constructor(
    readonly options: CoreOptions,
    private readonly emit: <Type extends EventType>(
      event: Type,
      payload: EventPayload<Type>,
    ) => void,
  ) {}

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
    this.revision = 0;
    this.savedRevision = 0;
    this.history.clear();
    this.emit("history", this.history.status());
    this.announceDirty(true);
  }

  /** Counts one applied change: new revision, `meta` stamped, events announced. */
  commitChange(touched: Iterable<Id>, schemaChanged: boolean): void {
    const document = this.requireDocument().document;
    this.revision += 1;
    document.meta.updated_at = this.options.now().toISOString();
    document.meta.app_version = this.options.appVersion;
    this.announceChange(document, touched, schemaChanged);
    this.emit("history", this.history.status());
    this.announceDirty(false);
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
      const entry = existing.has(id) ? indexEntryFor(document, id) : null;
      if (entry) {
        index.push(entry);
      }
    }
    const tables = document.schema.tables;
    this.emit("changed", {
      revision: this.revision,
      ids,
      upserted: [],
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
