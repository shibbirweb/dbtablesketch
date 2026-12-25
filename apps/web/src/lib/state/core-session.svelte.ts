// CoreSession (11-ui-architecture.md, State): what the UI knows about the open document, fed
// only by the core's responses and events, never ahead of them. It starts and holds the core
// (through CoreClient, CR-02.3) and opens documents in it. Created per editor page and provided
// through context; the canvas, panels and storage controller build on it.
import type {
  Dialect,
  EnumDetail,
  EventPayload,
  Id,
  IndexEntry,
  InputFormat,
  Operation,
  IssueList,
  ObjectDetail,
  RelationshipRender,
  RelationshipStyle,
  RenderData,
  RequestPayload,
  RequestResult,
  Scope,
  SqlFormatOptions,
  TypeCatalog,
} from "@dbtablesketch/core-protocol";
import { getContext, setContext } from "svelte";

import type { CoreClient } from "#lib/core";
import { messages } from "#lib/i18n/en.ts";

import { Announcer } from "./announcer.svelte.ts";
import { countAddedTables, type TableCap } from "./table-cap.ts";

export type ObjectCounts = { tables: number; columns: number; relationships: number };

export type HistoryState = {
  canUndo: boolean;
  canRedo: boolean;
  undoLabel: string | null;
  redoLabel: string | null;
};

/** What was typed in the code editor and is not in the core yet (CodeSync). */
export type CodeWriter = {
  readonly isAhead: boolean;
  /** Sends it at once, without waiting for the answer. */
  sendNow: () => void;
  /** Resolves once the core has it. */
  whenSent: () => Promise<void>;
};

/** What the core says of the DBML text. */
type CodeEventListeners = {
  onEdits: (event: EventPayload<"dbml.edits">) => void;
  onDiagnostics: (event: EventPayload<"dbml.diagnostics">) => void;
  onRewritten: (event: EventPayload<"dbml.rewritten">) => void;
};

const emptyHistory: HistoryState = {
  canUndo: false,
  canRedo: false,
  undoLabel: null,
  redoLabel: null,
};
const noCounts: ObjectCounts = { tables: 0, columns: 0, relationships: 0 };
const noIssues: IssueList = { errors: [], warnings: [] };

/** Relationships read for the columns they join; without ids until the answer is there. */
type JoinedColumns = {
  relationshipIds: ReadonlySet<Id> | null;
  relationships: Promise<readonly RelationshipRender[]>;
};

export class CoreSession {
  #client: CoreClient;
  #stopListening: (() => void)[];
  #isClosed = false;

  /** What the core supports (`open:dbtablesketch`, `op:table.add`, ...), from `hello`. */
  capabilities = $state.raw<readonly string[]>([]);
  /** The open document's id, or null before a document is open. */
  documentId = $state<string | null>(null);
  /** True for a file from a newer format version: it can be viewed, not edited or saved. */
  isReadOnly = $state(false);
  /** What the last open reported, such as an upgrade from an older format version. */
  warnings = $state.raw<string[]>([]);
  revision = $state(0);
  /** The core's word on changes since the document was opened or last serialized. */
  #isCoreDirty = $state(false);
  /**
   * What is typed in the code editor. Everything that reads or changes the document here asks it
   * first, so nothing typed is left out of a save, an export or an undo (CM-04.6).
   */
  codeWriter = $state.raw<CodeWriter | null>(null);
  history = $state.raw<HistoryState>(emptyHistory);
  issues = $state.raw<IssueList>(noIssues);
  counts = $state.raw<ObjectCounts>(noCounts);
  /** The open diagram's name, kept in step with the core after every change (undo included). */
  diagramName = $state("");
  dialect = $state<Dialect | "">("");
  /** The diagram's line notation (RL-10), kept in step like the name. */
  relationshipStyle = $state<RelationshipStyle>("crows_foot");
  /**
   * The diagram's `autosave_seconds` (DM-03.4), kept in step like the name, so server mode's
   * autosave follows Diagram settings and undo at once (DM-05.6); null is autosave off, and so is
   * no open diagram.
   */
  autosaveSeconds = $state<number | null>(null);
  /**
   * The diagram's `comments_collapsed` (DM-05.5), kept in step like the name, so the editor
   * opens it with comments hidden and follows Diagram settings and undo at once.
   */
  areCommentsCollapsed = $state(false);
  /** Counts documents opened in this session (open, new, restore), so views reload their data. */
  openCount = $state(0);
  /** The last answer of `joinedColumns`, while it is right. */
  #joinedColumns: JoinedColumns | null = null;
  readonly #codeListeners = new Set<CodeEventListeners>();
  readonly #changeListeners = new Set<(change: EventPayload<"changed">) => void>();
  /** Edits sent and not answered yet: undo and redo wait for them, so they undo the latest. */
  readonly #pendingEdits = new Set<Promise<unknown>>();
  /** Whether there are any, for what shows it: Undo is offered while an edit is on its way. */
  #isEditPending = $state(false);
  /** Says every change, undo and redo to screen readers (TH-04.3). */
  readonly announcer: Announcer;
  /** The merge key of the run said last: a run of merged changes (a nudge) is said once. */
  #lastAnnouncedMergeKey: string | null = null;
  /** The playground's table cap (PG-02); null everywhere else, where nothing is counted. */
  tableCap: TableCap | null = null;
  /** What each reading would add, by its id, for the table cap. */
  readonly #importedTables = new Map<string, { tables: number; replacedTables: number }>();

  constructor(client: CoreClient, announcer: Announcer = new Announcer()) {
    this.#client = client;
    this.announcer = announcer;
    this.#stopListening = this.#listenTo(client);
  }

  /**
   * After the core crashed (CR-02.4): drops the old core (its waiting requests have failed),
   * forgets what the UI knew of its document and greets the new core. Opening the diagram again
   * is the caller's job (DiagramStorageController.reopenAfterCrash).
   */
  async restart(client: CoreClient, clientVersion: string): Promise<void> {
    if (this.#isClosed) {
      client.close();
      return;
    }
    for (const stopListening of this.#stopListening) {
      stopListening();
    }
    this.#client.close();
    this.#client = client;
    this.#stopListening = this.#listenTo(client);
    this.#pendingEdits.clear();
    this.#isEditPending = false;
    this.#importedTables.clear();
    this.documentId = null;
    this.#isCoreDirty = false;
    this.history = emptyHistory;
    this.issues = noIssues;
    await this.start(clientVersion);
  }

  /** Greets the core and keeps its capabilities. */
  async start(clientVersion: string): Promise<void> {
    const hello = await this.#client.request("hello", { client_version: clientVersion });
    this.capabilities = hello.capabilities;
  }

  /** Whether the document has changes since it was opened or last serialized, typed code too. */
  get isDirty(): boolean {
    return this.#isCoreDirty || (this.codeWriter?.isAhead ?? false);
  }

  /** Whether the core supports a request, operation (`op:...`) or format (`open:sql`). */
  can(capability: string): boolean {
    return this.capabilities.includes(capability);
  }

  /**
   * Opens a document from file bytes. The bytes are copied first, because the core takes
   * (transfers) the buffer it is sent. Throws a CoreRequestError when the core refuses them.
   * `diagramName` names a diagram the core makes from another format (an SQL file).
   */
  async open(
    bytes: ArrayBuffer,
    format?: RequestPayload<"open">["format"],
    diagramName?: string,
  ): Promise<RequestResult<"open">> {
    const opened = await this.#client.request("open", {
      bytes: bytes.slice(0),
      format,
      ...(diagramName === undefined ? {} : { name: diagramName }),
    });
    await this.#adopt(opened.document_id, opened.read_only, opened.warnings);
    return opened;
  }

  /** Starts a new, empty document. */
  async create(diagramName: string, dialect: Dialect): Promise<string> {
    const created = await this.#client.request("new", { name: diagramName, dialect });
    await this.#adopt(created.document_id, false, []);
    return created.document_id;
  }

  /**
   * Applies a batch of operations as one undo step (09-core-interface.md, Editing: apply).
   * State follows from the core's events; throws a CoreRequestError when the core refuses. The
   * result carries a `dialect.change` report (DB-14.2). Throws a TableCapError, and sends nothing,
   * when it would add more tables than the playground allows (PG-02.2).
   */
  async apply(
    label: string,
    operations: Operation[],
    mergeKey: string | null = null,
  ): Promise<RequestResult<"apply">> {
    this.codeWriter?.sendNow();
    const applying = this.#sendWithinTableCap(
      () => countAddedTables(operations),
      () => this.#client.request("apply", { label, merge_key: mergeKey, ops: operations }),
    );
    this.#editStarted(applying);
    let applied: RequestResult<"apply">;
    try {
      applied = await applying;
    } finally {
      this.#editEnded(applying);
    }
    await this.#refreshSummary();
    this.#announceChange(label, mergeKey);
    return applied;
  }

  /**
   * Makes a link's changes on a new diagram as one undo step (`patch.apply`, PG-04.3), with new ids
   * for the link's own. Throws a CoreRequestError whose `op_index` is the failing change, or a
   * TableCapError when the new diagram has more tables than the playground allows (PG-02.3).
   */
  async applyPatch(label: string, operations: Operation[], snapStep: number): Promise<void> {
    await this.#client.request("patch.apply", { label, ops: operations, snap_step: snapStep });
    await this.requireTableCap();
  }

  /** Throws a TableCapError when the open document has more tables than the playground allows. */
  async requireTableCap(): Promise<void> {
    if (this.tableCap !== null) {
      await this.tableCap.check((await this.summary()).tables);
    }
  }

  /**
   * Reads import input (IM-01, IM-02, IM-04) without changing the document: the detected or
   * chosen format and dialect, counts, warnings, skipped statements and name clashes. The bytes
   * are copied first, as for `open`. Throws a CoreRequestError (`parse_error`, `too_large`).
   */
  async parseImport(
    bytes: ArrayBuffer,
    format?: InputFormat,
    dialect?: Dialect,
  ): Promise<RequestResult<"import.parse">> {
    const reading = await this.#client.request("import.parse", {
      bytes: bytes.slice(0),
      ...(format === undefined ? {} : { format }),
      ...(dialect === undefined ? {} : { dialect }),
    });
    if (this.tableCap !== null) {
      this.#importedTables.set(reading.import_id, {
        tables: reading.stats.tables,
        replacedTables: reading.conflicts.length,
      });
    }
    return reading;
  }

  /** Lays SQL out anew (TL-01); needs no open diagram. Throws as `parseImport` does. */
  async formatSql(text: string, dialect: Dialect, options: SqlFormatOptions): Promise<string> {
    return (await this.#client.request("sql.format", { text, dialect, options })).text;
  }

  /** Forgets a reading that will not be applied. */
  async discardImport(importId: string): Promise<void> {
    this.#importedTables.delete(importId);
    await this.#client.request("import.discard", { import_id: importId });
  }

  /**
   * Applies a reading as one undo step (IM-03), keeping both tables or overriding existing ones
   * on a name clash; its positions go on `snapStep` (whole units when null). Tracked like an
   * `apply`, and refused as one over the playground's table cap.
   */
  async applyImport(
    importId: string,
    onConflict: RequestPayload<"import.apply">["on_conflict"],
    snapStep: number | null,
  ): Promise<RequestResult<"import.apply">> {
    this.codeWriter?.sendNow();
    const applying = this.#sendWithinTableCap(
      () => {
        const { tables, replacedTables } = this.#importedTables.get(importId) ?? {
          tables: 0,
          replacedTables: 0,
        };
        return onConflict === "override" ? tables - replacedTables : tables;
      },
      () =>
        this.#client.request("import.apply", {
          import_id: importId,
          on_conflict: onConflict,
          snap_step: snapStep,
        }),
    );
    this.#editStarted(applying);
    let applied: RequestResult<"import.apply">;
    try {
      applied = await applying;
    } finally {
      this.#editEnded(applying);
    }
    await this.#refreshSummary();
    this.#importedTables.delete(importId);
    // The core names the step ("Import"); its history event has come in by now.
    const importLabel = this.history.undoLabel;
    if (importLabel !== null) {
      this.#announceChange(importLabel, null);
    }
    return applied;
  }

  /**
   * Reset all positions (`layout.auto`, CV-05.2): the core lays the whole diagram out as one undo
   * step, positions on `snapStep` (whole units when null). Tracked like an `apply`.
   */
  async layOutDiagram(label: string, snapStep: number | null): Promise<void> {
    this.codeWriter?.sendNow();
    const layingOut = this.#client.request("layout.auto", {
      scope: "all",
      label,
      snap_step: snapStep,
    });
    this.#editStarted(layingOut);
    try {
      await layingOut;
    } finally {
      this.#editEnded(layingOut);
    }
    await this.#refreshSummary();
    this.#announceChange(label, null);
  }

  /** Sends a change at once, or through the table cap when there is one and it adds tables. */
  #sendWithinTableCap<Result>(
    countAdded: () => number,
    send: () => Promise<Result>,
  ): Promise<Result> {
    if (this.tableCap === null) {
      return send();
    }
    const addedTables = countAdded();
    return addedTables > 0
      ? this.tableCap.sendWithin(addedTables, () => this.counts.tables, send)
      : send();
  }

  #editStarted(edit: Promise<unknown>): void {
    this.#pendingEdits.add(edit);
    this.#isEditPending = true;
  }

  #editEnded(edit: Promise<unknown>): void {
    this.#pendingEdits.delete(edit);
    this.#isEditPending = this.#pendingEdits.size > 0;
  }

  hasPendingEdits(): boolean {
    return this.#isEditPending || (this.codeWriter?.isAhead ?? false);
  }

  /** Resolves once every edit so far, typed code too, has been answered (accepted or refused). */
  async whenEditsSettle(): Promise<void> {
    await this.#whenCodeSent();
    while (this.#pendingEdits.size > 0) {
      await Promise.allSettled([...this.#pendingEdits]);
    }
  }

  async #whenCodeSent(): Promise<void> {
    if (this.codeWriter?.isAhead) {
      await this.codeWriter.whenSent();
    }
  }

  /**
   * Calls `listener` with every `changed` event (the light index, the render cache and panels
   * patch themselves from it). Returns a function that stops listening.
   */
  onChange(listener: (change: EventPayload<"changed">) => void): () => void {
    this.#changeListeners.add(listener);
    return () => this.#changeListeners.delete(listener);
  }

  /** The core's size and memory for the memory panel (PF-02.2). */
  async readStats(): Promise<RequestResult<"stats">> {
    return this.#client.request("stats", {});
  }

  /** Subscribes to a view rectangle (`viewport.set`) and returns its render data. */
  async setViewport(payload: RequestPayload<"viewport.set">): Promise<RenderData[]> {
    const { render } = await this.#client.request("viewport.set", payload);
    return render;
  }

  /**
   * Shows or hides comments on the canvas (`view.set`, CO-12.3). Table heights change with it,
   * so the caller loads the light index and the view again afterwards.
   */
  async setCommentsShown(isShown: boolean): Promise<void> {
    await this.#client.request("view.set", { show_comments: isShown });
  }

  /** The dialect's column types and default value functions (`catalog.get`, CO-03). */
  async typeCatalog(dialect: Dialect): Promise<TypeCatalog> {
    return this.#client.request("catalog.get", { dialect });
  }

  /** One object's full detail (`object.get`), for the panels. */
  async objectDetail(id: Id): Promise<ObjectDetail> {
    const { object } = await this.#client.request("object.get", { id });
    return object;
  }

  /** The diagram's named enum types with the columns using each (`enums.get`, CO-09.5). */
  async namedEnums(): Promise<EnumDetail[]> {
    const { enums } = await this.#client.request("enums.get", {});
    return enums;
  }

  /** The dialect's default schema and the diagram's others, with their tables (`schemas.get`). */
  async schemas(): Promise<RequestResult<"schemas.get">> {
    return this.#client.request("schemas.get", {});
  }

  /**
   * Matches over table and column names (`search`): fuzzy by default, or only names that hold
   * the query as written (`contains`, the Tables list search), or tables and `table.column` text
   * holding it in diagram order (`qualified`, the command palette).
   */
  async search(
    query: string,
    limit: number,
    match: "fuzzy" | "contains" | "qualified" = "fuzzy",
  ): Promise<RequestResult<"search">["matches"]> {
    const { matches } = await this.#client.request("search", { query, limit, match });
    return matches;
  }

  // A rename, its undo or redo: the name follows the core, never the UI's guess.
  // Said as the design preview does: "Undone: <label>" and "Redone: <label>".
  async undo(): Promise<void> {
    await this.whenEditsSettle();
    const label = this.history.undoLabel;
    await this.#client.request("undo", {});
    await this.#refreshSummary();
    this.#lastAnnouncedMergeKey = null;
    if (label !== null) {
      this.announcer.say(messages.undoFeedback.undone(label));
    }
  }

  async redo(): Promise<void> {
    await this.whenEditsSettle();
    const label = this.history.redoLabel;
    await this.#client.request("redo", {});
    await this.#refreshSummary();
    this.#lastAnnouncedMergeKey = null;
    if (label !== null) {
      this.announcer.say(messages.undoFeedback.redone(label));
    }
  }

  /** Says a change by its undo label, once for a run of changes sharing a merge key. */
  #announceChange(label: string, mergeKey: string | null): void {
    const isSameRun = mergeKey !== null && mergeKey === this.#lastAnnouncedMergeKey;
    this.#lastAnnouncedMergeKey = mergeKey;
    if (!isSameRun) {
      this.announcer.say(label);
    }
  }

  /** The open diagram's name, dialect, read-only flag and counts. */
  async summary(): Promise<RequestResult<"diagram.summary">> {
    return this.#client.request("diagram.summary", {});
  }

  /** The light index of every table, group and note (`index.get`). */
  async objectIndex(): Promise<IndexEntry[]> {
    const { entries } = await this.#client.request("index.get", {});
    return entries;
  }

  /** The diagram as DBML for an editor that shows it from now on (`dbml.get`, CM-01.1). */
  async openCode(): Promise<RequestResult<"dbml.get">> {
    return this.#client.request("dbml.get", {});
  }

  /**
   * Edits of the DBML text (`dbml.edit`, CM-03.5), which change the diagram as one undo step. Sent
   * before this returns, and tracked like an `apply`.
   */
  async editCode(edit: RequestPayload<"dbml.edit">): Promise<RequestResult<"dbml.edit">> {
    const editing = this.#client.request("dbml.edit", edit);
    this.#editStarted(editing);
    try {
      return await editing;
    } finally {
      this.#editEnded(editing);
      // A `Project` block names the diagram (CM-03.8).
      void this.#refreshSummary();
    }
  }

  /** Where a table stands in the DBML text, or what stands at a place of it (`dbml.locate`). */
  async locateCode(target: RequestPayload<"dbml.locate">): Promise<RequestResult<"dbml.locate">> {
    return this.#client.request("dbml.locate", target);
  }

  /** The changes that lay the DBML text out as the app writes it (`dbml.format`, CM-08). */
  async formatCode(editorRevision: number): Promise<RequestResult<"dbml.format">> {
    return this.#client.request("dbml.format", { editor_revision: editorRevision });
  }

  /** The whole diagram's DBML file as text (CM-10.1). */
  async wholeCode(): Promise<string> {
    const { bytes } = await this.exportFile("dbml", "all", {});
    // The mark at the start of a text is part of it.
    return new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes);
  }

  /** Hears what the core says of the DBML text, also after the core was restarted. */
  listenToCode(listeners: CodeEventListeners): void {
    this.#codeListeners.add(listeners);
  }

  /** No editor shows the DBML text any more (`dbml.close`). */
  async closeCode(): Promise<void> {
    await this.#client.request("dbml.close", {});
  }

  /** Our JSON and its DBML text for tables, groups and notes (`clipboard.copy`, SE-03). */
  async copyToClipboard(ids: Id[]): Promise<{ json: string; dbml: string }> {
    const { json, dbml } = await this.#client.request("clipboard.copy", { ids });
    return { json, dbml };
  }

  /** The clipboard payload (our JSON) for tables, groups and notes (`clipboard.copy`). */
  async copyObjects(ids: Id[]): Promise<string> {
    const { json } = await this.#client.request("clipboard.copy", { ids });
    return json;
  }

  /** What differs from the older file to the newer one (`diff`, VH-05.1); needs no open document. */
  async diff(base: ArrayBuffer, other: ArrayBuffer): Promise<RequestResult<"diff">> {
    return this.#client.request("diff", { base: base.slice(0), other: other.slice(0) });
  }

  /**
   * The document's bytes as a `.dbts.json` file. By default the core marks them saved (dirty
   * clears); a recovery draft passes `markSaved: false`, so the changes stay unsaved. A reader that
   * reads again after every change, as the docs do, passes `waitsForCode: false`: it gets the
   * document as the core has it, without what is still being typed.
   */
  async serialize(
    options: { markSaved?: boolean; waitsForCode?: boolean } = {},
  ): Promise<ArrayBuffer> {
    if (options.waitsForCode ?? true) {
      await this.#whenCodeSent();
    }
    const { bytes } = await this.#client.request("serialize", {
      format: "dbtablesketch",
      mark_saved: options.markSaved ?? true,
    });
    return bytes;
  }

  /** Writes the scope in a format (09-core-interface.md, Export): the file's name, type and bytes. */
  async exportFile(
    format: RequestPayload<"export">["format"],
    scope: Scope,
    options: Record<string, unknown>,
  ): Promise<RequestResult<"export">> {
    await this.#whenCodeSent();
    return this.#client.request("export", { format, scope, options });
  }

  /**
   * The scope's render data at the full level, whatever the zoom, with objects outside the view
   * too, for image export (EX-07.5, 11-ui-architecture.md, Image export).
   */
  async renderScope(scope: Scope): Promise<RenderData[]> {
    await this.#whenCodeSent();
    const { render } = await this.#client.request("render.get", { scope, detail: "full" });
    return render;
  }

  /**
   * Every relationship with its two ends, from the whole diagram's render data at the compact
   * level (names and colors only), so a column's links are found wherever its tables are.
   */
  async relationshipEnds(): Promise<RelationshipRender[]> {
    const { render } = await this.#client.request("render.get", {
      scope: "all",
      detail: "compact",
    });
    return render.filter((data): data is RelationshipRender => data.kind === "relationship");
  }

  /**
   * Every relationship for the columns it joins, and nothing else of it: kept until a relationship
   * is added, changed or removed, so typing with a table open in the list does not send the whole
   * diagram again after each pause (CM-03.6).
   */
  joinedColumns(): Promise<readonly RelationshipRender[]> {
    if (this.#joinedColumns === null) {
      const read: JoinedColumns = { relationshipIds: null, relationships: this.relationshipEnds() };
      read.relationships.then(
        (relationships) => {
          read.relationshipIds = new Set(relationships.map(({ id }) => id));
        },
        () => this.#forgetJoinedColumns(read),
      );
      this.#joinedColumns = read;
    }
    return this.#joinedColumns.relationships;
  }

  #forgetJoinedColumns(read: JoinedColumns): void {
    if (this.#joinedColumns === read) {
      this.#joinedColumns = null;
    }
  }

  /** Whether the relationships read before are still all there are, with the same columns. */
  #areJoinedColumnsKept(change: EventPayload<"changed">): boolean {
    const knownIds = this.#joinedColumns?.relationshipIds;
    return (
      knownIds !== undefined &&
      knownIds !== null &&
      (change.counts?.relationships ?? knownIds.size) === knownIds.size &&
      ![...change.ids, ...change.removed].some((id) => knownIds.has(id))
    );
  }

  /** Stops listening and stops the core. */
  close(): void {
    this.#isClosed = true;
    for (const stopListening of this.#stopListening) {
      stopListening();
    }
    this.#client.close();
  }

  /** Feeds this session's state from the core's events; returns the functions that stop it. */
  #listenTo(client: CoreClient): (() => void)[] {
    return [
      client.on("changed", (payload) => {
        for (const listener of this.#changeListeners) {
          listener(payload);
        }
      }),
      client.on("changed", (payload) => {
        if (!this.#areJoinedColumnsKept(payload)) {
          this.#joinedColumns = null;
        }
        this.revision = payload.revision;
        if (payload.counts) {
          this.counts = payload.counts;
        }
      }),
      client.on("history", (payload) => {
        this.history = {
          canUndo: payload.can_undo,
          canRedo: payload.can_redo,
          undoLabel: payload.undo_label,
          redoLabel: payload.redo_label,
        };
      }),
      client.on("dirty", (payload) => {
        this.#isCoreDirty = payload.dirty;
      }),
      client.on("dbml.edits", (payload) => {
        for (const { onEdits } of this.#codeListeners) {
          onEdits(payload);
        }
      }),
      client.on("dbml.diagnostics", (payload) => {
        for (const { onDiagnostics } of this.#codeListeners) {
          onDiagnostics(payload);
        }
      }),
      client.on("dbml.rewritten", (payload) => {
        for (const { onRewritten } of this.#codeListeners) {
          onRewritten(payload);
        }
      }),
      client.on("issues", (payload) => {
        this.issues = payload;
      }),
    ];
  }

  async #adopt(documentId: string, isReadOnly: boolean, warnings: string[]): Promise<void> {
    const stats = await this.#client.request("stats", {});
    this.#joinedColumns = null;
    this.documentId = documentId;
    this.isReadOnly = isReadOnly;
    this.warnings = warnings;
    this.revision = stats.revision;
    this.counts = {
      tables: stats.tables,
      columns: stats.columns,
      relationships: stats.relationships,
    };
    await this.#refreshSummary();
    this.openCount += 1;
  }

  async #refreshSummary(): Promise<void> {
    if (!this.documentId) {
      return;
    }
    try {
      const summary = await this.#client.request("diagram.summary", {});
      this.diagramName = summary.name;
      this.dialect = summary.dialect;
      this.relationshipStyle = summary.relationship_style;
      this.autosaveSeconds = summary.autosave_seconds;
      this.areCommentsCollapsed = summary.comments_collapsed;
    } catch {
      // Closed or replaced meanwhile: the next open or change refreshes it.
    }
  }
}

const contextKey = Symbol("core-session");

export function provideCoreSession(session: CoreSession): CoreSession {
  return setContext(contextKey, session);
}

export function useCoreSession(): CoreSession {
  return getContext<CoreSession>(contextKey);
}
