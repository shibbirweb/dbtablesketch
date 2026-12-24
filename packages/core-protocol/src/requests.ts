// Every request the UI sends and the result the core answers with (09-core-interface.md). The
// payload and result types are generated from the Rust core with ts-rs (`./generated/`, CR-03.13);
// `RequestMap` names them per request, and the names derived from it are written here.
import type { TypeCatalog } from "./catalog";
import type { IssueList } from "./events";
import type { Exact } from "./exact";
import type { ApplyPayload } from "./generated/ApplyPayload";
import type { ApplyResult } from "./generated/ApplyResult";
import type { CancelPayload } from "./generated/CancelPayload";
import type { CatalogGetPayload } from "./generated/CatalogGetPayload";
import type { ClipboardCopyPayload } from "./generated/ClipboardCopyPayload";
import type { ClipboardCopyResult } from "./generated/ClipboardCopyResult";
import type { ColumnWithoutExactMatch } from "./generated/ColumnWithoutExactMatch";
import type { CoreKind } from "./generated/CoreKind";
import type { DbmlEditPayload } from "./generated/DbmlEditPayload";
import type { DbmlEditResult } from "./generated/DbmlEditResult";
import type { DbmlFormatPayload } from "./generated/DbmlFormatPayload";
import type { DbmlFormatResult } from "./generated/DbmlFormatResult";
import type { DbmlLocatePayload } from "./generated/DbmlLocatePayload";
import type { DbmlLocateResult } from "./generated/DbmlLocateResult";
import type { DbmlGetResult } from "./generated/DbmlGetResult";
import type { DiagramSummaryResult } from "./generated/DiagramSummaryResult";
import type { DialectChangeReport } from "./generated/DialectChangeReport";
import type { DiffPayload } from "./generated/DiffPayload";
import type { DiffResult } from "./generated/DiffResult";
import type { Empty } from "./generated/Empty";
import type { EnumDetail } from "./generated/EnumDetail";
import type { EnumsGetResult } from "./generated/EnumsGetResult";
import type { ExportFormat } from "./generated/ExportFormat";
import type { ExportPayload } from "./generated/ExportPayload";
import type { ExportResult } from "./generated/ExportResult";
import type { HelloPayload } from "./generated/HelloPayload";
import type { HelloResult } from "./generated/HelloResult";
import type { ImportApplyPayload } from "./generated/ImportApplyPayload";
import type { ImportApplyResult } from "./generated/ImportApplyResult";
import type { ImportDiscardPayload } from "./generated/ImportDiscardPayload";
import type { ImportParsePayload } from "./generated/ImportParsePayload";
import type { ImportParseResult } from "./generated/ImportParseResult";
import type { IndexGetResult } from "./generated/IndexGetResult";
import type { InputFormat } from "./generated/InputFormat";
import type { LayoutAutoPayload } from "./generated/LayoutAutoPayload";
import type { LayoutAutoResult } from "./generated/LayoutAutoResult";
import type { NewPayload } from "./generated/NewPayload";
import type { NewResult } from "./generated/NewResult";
import type { ObjectDetail } from "./generated/ObjectDetail";
import type { ObjectGetPayload } from "./generated/ObjectGetPayload";
import type { ObjectGetResult } from "./generated/ObjectGetResult";
import type { OpenPayload } from "./generated/OpenPayload";
import type { OpenResult } from "./generated/OpenResult";
import type { RedoResult } from "./generated/RedoResult";
import type { PatchApplyPayload } from "./generated/PatchApplyPayload";
import type { RenderGetPayload } from "./generated/RenderGetPayload";
import type { RenderGetResult } from "./generated/RenderGetResult";
import type { SchemaDetail } from "./generated/SchemaDetail";
import type { SchemasGetResult } from "./generated/SchemasGetResult";
import type { SearchPayload } from "./generated/SearchPayload";
import type { SearchResult } from "./generated/SearchResult";
import type { SerializePayload } from "./generated/SerializePayload";
import type { SerializeResult } from "./generated/SerializeResult";
import type { SqlFormatCase } from "./generated/SqlFormatCase";
import type { SqlFormatIndent } from "./generated/SqlFormatIndent";
import type { SqlFormatLogicalOperators } from "./generated/SqlFormatLogicalOperators";
import type { SqlFormatOptions } from "./generated/SqlFormatOptions";
import type { SqlFormatPayload } from "./generated/SqlFormatPayload";
import type { SqlFormatResult } from "./generated/SqlFormatResult";
import type { SqlFormatSemicolon } from "./generated/SqlFormatSemicolon";
import type { SqlFormatStyle } from "./generated/SqlFormatStyle";
import type { StatsResult } from "./generated/StatsResult";
import type { TextChange } from "./generated/TextChange";
import type { UndoResult } from "./generated/UndoResult";
import type { ViewportSetPayload } from "./generated/ViewportSetPayload";
import type { ViewportSetResult } from "./generated/ViewportSetResult";
import type { ViewSetPayload } from "./generated/ViewSetPayload";

export type {
  ColumnWithoutExactMatch,
  CoreKind,
  DialectChangeReport,
  EnumDetail,
  ExportFormat,
  InputFormat,
  ObjectDetail,
  SchemaDetail,
  SqlFormatCase,
  SqlFormatIndent,
  SqlFormatLogicalOperators,
  SqlFormatOptions,
  SqlFormatSemicolon,
  SqlFormatStyle,
  TextChange,
};

/** Each request's payload and result, by request name. */
export type RequestMap = {
  // Session
  hello: { payload: HelloPayload; result: HelloResult };
  new: { payload: NewPayload; result: NewResult };
  open: { payload: OpenPayload; result: OpenResult };
  close: { payload: Empty; result: Empty };
  serialize: { payload: SerializePayload; result: SerializeResult };
  stats: { payload: Empty; result: StatsResult };
  "diagram.summary": { payload: Empty; result: DiagramSummaryResult };
  cancel: { payload: CancelPayload; result: Empty };

  // Editing and history
  apply: { payload: ApplyPayload; result: ApplyResult };
  "patch.apply": { payload: PatchApplyPayload; result: ApplyResult };
  undo: { payload: Empty; result: UndoResult };
  redo: { payload: Empty; result: RedoResult };

  // Viewing
  "index.get": { payload: Empty; result: IndexGetResult };
  "viewport.set": { payload: ViewportSetPayload; result: ViewportSetResult };
  "object.get": { payload: ObjectGetPayload; result: ObjectGetResult };
  "enums.get": { payload: Empty; result: EnumsGetResult };
  "schemas.get": { payload: Empty; result: SchemasGetResult };
  "render.get": { payload: RenderGetPayload; result: RenderGetResult };
  "view.set": { payload: ViewSetPayload; result: Empty };
  search: { payload: SearchPayload; result: SearchResult };

  // Import and export
  "import.parse": { payload: ImportParsePayload; result: ImportParseResult };
  "import.apply": { payload: ImportApplyPayload; result: ImportApplyResult };
  "import.discard": { payload: ImportDiscardPayload; result: Empty };
  export: { payload: ExportPayload; result: ExportResult };

  // Catalog
  "catalog.get": { payload: CatalogGetPayload; result: TypeCatalog };

  // Tools
  "layout.auto": { payload: LayoutAutoPayload; result: LayoutAutoResult };
  validate: { payload: Empty; result: IssueList };
  "clipboard.copy": { payload: ClipboardCopyPayload; result: ClipboardCopyResult };
  diff: { payload: DiffPayload; result: DiffResult };
  "sql.format": { payload: SqlFormatPayload; result: SqlFormatResult };

  // Code mode (Phase 2)
  "dbml.get": { payload: Empty; result: DbmlGetResult };
  "dbml.edit": { payload: DbmlEditPayload; result: DbmlEditResult };
  "dbml.close": { payload: Empty; result: Empty };
  "dbml.format": { payload: DbmlFormatPayload; result: DbmlFormatResult };
  "dbml.locate": { payload: DbmlLocatePayload; result: DbmlLocateResult };
};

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
  "patch.apply",
  "undo",
  "redo",
  "index.get",
  "viewport.set",
  "object.get",
  "enums.get",
  "schemas.get",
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
  "sql.format",
  "dbml.get",
  "dbml.edit",
  "dbml.close",
  "dbml.format",
  "dbml.locate",
] as const;

export const requestListIsExact: Exact<(typeof requestTypes)[number], RequestType> = true;
