// Every request the UI sends and the result the core answers with (09-core-interface.md).
import type { TypeCatalog } from "./catalog";
import type { Exact } from "./exact";
import type { IssueList } from "./events";
import type { TextChange } from "./generated/TextChange";
import type { Diagram, Dialect, Enum, Id, RelationshipStyle, Settings } from "./model";
import type { Operation } from "./operations";
import type { Detail, IndexEntry, Rect, RenderData, Scope } from "./render";

export type CoreKind = "ts" | "rust" | "stub";

/** Formats `open` and `import.parse` read; detected from the bytes when omitted. */
export type InputFormat = "dbtablesketch" | "sql" | "dbml" | "rails";

export type ExportFormat =
  "sql" | "laravel" | "laravel_blueprint" | "adonis" | "json" | "dbml" | "markdown_ai";

type Empty = Record<string, never>;

/**
 * A column whose type had no exact match in the dialect a `dialect.change` switched to (DB-14.2):
 * a nearest type that holds less or means something else, or a type the dialect does not know,
 * which is kept. Types are written as people read them (`uuid`, `char(36)`, `text[]`).
 */
export type ColumnWithoutExactMatch = {
  table_id: Id;
  column_id: Id;
  table_name: string;
  column_name: string;
  old_type: string;
  new_type: string;
};

/** What a `dialect.change` did: the dialects and every column without an exact match. */
export type DialectChangeReport = {
  from: Dialect;
  to: Dialect;
  columns_without_exact_match: ColumnWithoutExactMatch[];
};

export type RequestMap = {
  // Session
  hello: {
    payload: { client_version: string };
    result: {
      core: CoreKind;
      core_version: string;
      protocol_version: number;
      capabilities: string[];
    };
  };
  new: {
    payload: { name: string; dialect: Dialect; settings?: Partial<Settings> };
    result: { document_id: Id };
  };
  open: {
    /** `name`: the name of a diagram made from another format (SQL), usually the file's name. */
    payload: { bytes: ArrayBuffer; format?: InputFormat; name?: string };
    /** `read_only`: the file is from a newer format_version; editing and saving fail (CR-06.3). */
    result: { document_id: Id; warnings: string[]; read_only: boolean };
  };
  close: { payload: Empty; result: Empty };
  serialize: {
    /** `mark_saved` (default true): false gives the bytes for a recovery draft and leaves dirty alone. */
    payload: { format: "dbtablesketch"; mark_saved?: boolean };
    result: { bytes: ArrayBuffer };
  };
  stats: {
    payload: Empty;
    result: {
      wasm_memory_bytes: number;
      /** The TypeScript core's used JS heap in its worker, where the browser tells it (D12, D4). */
      core_heap_bytes?: number;
      tables: number;
      columns: number;
      relationships: number;
      revision: number;
    };
  };
  "diagram.summary": {
    payload: Empty;
    /** What a diagram list shows without reading the whole document. */
    result: {
      document_id: Id;
      name: string;
      dialect: Dialect;
      /** The diagram's line notation (RL-10), so the canvas draws the ends the same for all. */
      relationship_style: RelationshipStyle;
      read_only: boolean;
      tables: number;
      columns: number;
      relationships: number;
      groups: number;
      notes: number;
    };
  };
  cancel: { payload: { job_id: string }; result: Empty };

  // Editing and history
  apply: {
    payload: { label: string; merge_key: string | null; ops: Operation[] };
    /** `dialect_change` comes only from a batch with a `dialect.change` (DB-14.2). */
    result: { revision: number; issues_changed: boolean; dialect_change?: DialectChangeReport };
  };
  undo: { payload: Empty; result: { revision: number } };
  redo: { payload: Empty; result: { revision: number } };

  // Viewing
  "index.get": { payload: Empty; result: { entries: IndexEntry[] } };
  "viewport.set": {
    payload: { rect: Rect; zoom: number; detail: Detail };
    result: { render: RenderData[] };
  };
  "object.get": { payload: { id: Id }; result: { object: ObjectDetail } };
  /**
   * The diagram's named enum types in full, in the diagram's order, each with the number of
   * columns using it, for the type picker's Enums group and the values row (CO-09.5).
   */
  "enums.get": { payload: Empty; result: { enums: EnumDetail[] } };
  "render.get": { payload: { scope: Scope; detail: Detail }; result: { render: RenderData[] } };
  /**
   * View options that change what the canvas draws and so the sizes in the light index:
   * `show_comments` draws every comment under its row and header (CO-12.3). Kept for the
   * session, across `new` and `open`; the UI asks for the index and the view again after it.
   */
  "view.set": { payload: { show_comments: boolean }; result: Empty };
  /**
   * Matches over table and column names. `match` is `"fuzzy"` (the default: letters in order
   * count, and `table.column` searches columns by both names) or `"contains"` (a name holds the
   * query as written, ignoring case, as the Tables list search does, NV-07) or `"qualified"`
   * (the command palette, NV-03: tables whose name contains the query and columns whose
   * `table.column` contains it, ignoring case, in diagram order, not ranked).
   */
  search: {
    payload: { query: string; limit: number; match?: "fuzzy" | "contains" | "qualified" };
    result: {
      matches: {
        kind: "table" | "column";
        id: Id;
        table_id: Id;
        name: string;
        score: number;
        /** A column's type as people read it (`varchar(255)`, an enum's name); absent for tables. */
        column_type?: string;
      }[];
    };
  };

  // Import and export
  "import.parse": {
    payload: { bytes: ArrayBuffer; format?: InputFormat; dialect?: Dialect };
    result: {
      import_id: string;
      format: InputFormat;
      /** The dialect the input was read as: the one asked for, detected, or the file's own. */
      dialect: Dialect;
      stats: {
        tables: number;
        columns: number;
        relationships: number;
        indexes: number;
        groups: number;
        notes: number;
      };
      warnings: { line: number | null; message: string }[];
      skipped: { line: number | null; statement: string }[];
      conflicts: string[];
    };
  };
  "import.apply": {
    payload: {
      import_id: string;
      on_conflict: "keep_both" | "override";
      position?: { x: number; y: number };
    };
    result: { revision: number; created_ids: Id[] };
  };
  "import.discard": { payload: { import_id: string }; result: Empty };
  export: {
    payload: { format: ExportFormat; scope: Scope; options: Record<string, unknown> };
    result: { filename: string; mime: string; bytes: ArrayBuffer };
  };

  // Catalog
  /** The column types and default value functions of a dialect (06-data-model.md, Type catalog). */
  "catalog.get": { payload: { dialect: Dialect }; result: TypeCatalog };

  // Tools
  /**
   * Reset all positions (CV-05.2): lays the diagram out by relationships as one undo step named
   * `label`, every position rounded to `snap_step` (whole units when null or left out), locked
   * tables left where they are and every line put back on its automatic route. Only scope
   * `"all"` for now.
   */
  "layout.auto": {
    payload: { scope: Scope; label: string; snap_step?: number | null };
    result: { revision: number };
  };
  validate: { payload: Empty; result: IssueList };
  "clipboard.copy": { payload: { ids: Id[] }; result: { json: string; dbml: string } };
  diff: {
    payload: { base: ArrayBuffer; other: ArrayBuffer } | { base_version: Id; other_version: Id };
    result: { added: Id[]; changed: Id[]; removed: Id[] };
  };

  // Code mode (Phase 2)
  "dbml.get": { payload: Empty; result: { text: string } };
  "dbml.edit": {
    payload: { changes: TextChange[]; editor_revision: number };
    result: { revision: number };
  };
};

export type { TextChange };

/** Full detail of one object for the inspector: the document object itself. */
/** A named enum type with the number of columns using it (`enums.get`). */
export type EnumDetail = Enum & { column_count: number };

export type ObjectDetail =
  | { kind: "table"; table: Diagram["schema"]["tables"][number] }
  | { kind: "relationship"; relationship: Diagram["schema"]["relationships"][number] }
  | { kind: "group"; group: Diagram["schema"]["groups"][number] }
  | { kind: "note"; note: Diagram["schema"]["notes"][number] };

export type RequestType = keyof RequestMap;
export type RequestPayload<Type extends RequestType> = RequestMap[Type]["payload"];
export type RequestResult<Type extends RequestType> = RequestMap[Type]["result"];

/** Every request name, in the order of 09-core-interface.md. */
export const requestTypes = [
  "hello",
  "new",
  "open",
  "close",
  "serialize",
  "stats",
  "diagram.summary",
  "cancel",
  "apply",
  "undo",
  "redo",
  "index.get",
  "viewport.set",
  "object.get",
  "enums.get",
  "render.get",
  "view.set",
  "search",
  "import.parse",
  "import.apply",
  "import.discard",
  "export",
  "catalog.get",
  "layout.auto",
  "validate",
  "clipboard.copy",
  "diff",
  "dbml.get",
  "dbml.edit",
] as const;

export const requestListIsExact: Exact<(typeof requestTypes)[number], RequestType> = true;
