// Proves the request types ts-rs generates from the Rust core (`./generated/`) exactly the same as
// the hand-written ones in `./requests.ts` (CR-03.13): every request's payload and result, every
// object nested in them, and the named types. A mismatch is a compile error in `bun run check`.
// `Exact` alone lets a type with an extra optional field pass (each type is still assignable to
// the other), so every pair is also compared by its field names.
import { expect, test } from "vitest";

import type { TypeCatalog } from "./catalog";
import type { IssueList } from "./events";
import type { Exact } from "./exact";
import type { ApplyPayload } from "./generated/ApplyPayload";
import type { ApplyResult } from "./generated/ApplyResult";
import type { CancelPayload } from "./generated/CancelPayload";
import type { CatalogGetPayload } from "./generated/CatalogGetPayload";
import type { ClipboardCopyPayload } from "./generated/ClipboardCopyPayload";
import type { ClipboardCopyResult } from "./generated/ClipboardCopyResult";
import type { ColumnWithoutExactMatch as GeneratedColumnWithoutExactMatch } from "./generated/ColumnWithoutExactMatch";
import type { CoreKind as GeneratedCoreKind } from "./generated/CoreKind";
import type { DbmlEditPayload } from "./generated/DbmlEditPayload";
import type { DbmlEditResult } from "./generated/DbmlEditResult";
import type { DbmlGetResult } from "./generated/DbmlGetResult";
import type { DiagramSummaryResult } from "./generated/DiagramSummaryResult";
import type { DialectChangeReport as GeneratedDialectChangeReport } from "./generated/DialectChangeReport";
import type { DiffPayload } from "./generated/DiffPayload";
import type { DiffResult } from "./generated/DiffResult";
import type { Empty } from "./generated/Empty";
import type { EnumDetail as GeneratedEnumDetail } from "./generated/EnumDetail";
import type { EnumsGetResult } from "./generated/EnumsGetResult";
import type { ExportFormat as GeneratedExportFormat } from "./generated/ExportFormat";
import type { ExportPayload } from "./generated/ExportPayload";
import type { ExportResult } from "./generated/ExportResult";
import type { HelloPayload } from "./generated/HelloPayload";
import type { HelloResult } from "./generated/HelloResult";
import type { ImportApplyPayload } from "./generated/ImportApplyPayload";
import type { ImportApplyResult } from "./generated/ImportApplyResult";
import type { ImportConflictChoice } from "./generated/ImportConflictChoice";
import type { ImportDiscardPayload } from "./generated/ImportDiscardPayload";
import type { ImportParsePayload } from "./generated/ImportParsePayload";
import type { ImportParseResult } from "./generated/ImportParseResult";
import type { ImportStats } from "./generated/ImportStats";
import type { ImportWarning } from "./generated/ImportWarning";
import type { IndexGetResult } from "./generated/IndexGetResult";
import type { InputFormat as GeneratedInputFormat } from "./generated/InputFormat";
import type { LayoutAutoPayload } from "./generated/LayoutAutoPayload";
import type { LayoutAutoResult } from "./generated/LayoutAutoResult";
import type { NewPayload } from "./generated/NewPayload";
import type { NewResult } from "./generated/NewResult";
import type { ObjectDetail as GeneratedObjectDetail } from "./generated/ObjectDetail";
import type { ObjectGetPayload } from "./generated/ObjectGetPayload";
import type { ObjectGetResult } from "./generated/ObjectGetResult";
import type { OpenPayload } from "./generated/OpenPayload";
import type { OpenResult } from "./generated/OpenResult";
import type { RedoResult } from "./generated/RedoResult";
import type { RenderGetPayload } from "./generated/RenderGetPayload";
import type { RenderGetResult } from "./generated/RenderGetResult";
import type { SearchMatch } from "./generated/SearchMatch";
import type { SearchMatchKind } from "./generated/SearchMatchKind";
import type { SearchMatchRule } from "./generated/SearchMatchRule";
import type { SearchPayload } from "./generated/SearchPayload";
import type { SearchResult } from "./generated/SearchResult";
import type { SerializeFormat } from "./generated/SerializeFormat";
import type { SerializePayload } from "./generated/SerializePayload";
import type { SerializeResult } from "./generated/SerializeResult";
import type { SkippedStatement } from "./generated/SkippedStatement";
import type { StatsResult } from "./generated/StatsResult";
import type { UndoResult } from "./generated/UndoResult";
import type { ViewportSetPayload } from "./generated/ViewportSetPayload";
import type { ViewportSetResult } from "./generated/ViewportSetResult";
import type { ViewSetPayload } from "./generated/ViewSetPayload";
import type { Settings } from "./model";
import type {
  ColumnWithoutExactMatch,
  CoreKind,
  DialectChangeReport,
  EnumDetail,
  ExportFormat,
  InputFormat,
  ObjectDetail,
  RequestMap,
} from "./requests";

/** Whether both types are exact and have the same field names. */
type IsSameShape<Generated, HandWritten> = [Generated] extends [HandWritten]
  ? [HandWritten] extends [Generated]
    ? [keyof Generated] extends [keyof HandWritten]
      ? [keyof HandWritten] extends [keyof Generated]
        ? true
        : false
      : false
    : false
  : false;

/** `true` when both types have the same shape, otherwise `never`. */
type SameShape<Generated, HandWritten> =
  IsSameShape<Generated, HandWritten> extends true ? true : never;

type Payload<Type extends keyof RequestMap> = RequestMap[Type]["payload"];
type Result<Type extends keyof RequestMap> = RequestMap[Type]["result"];

/** One member of a union, picked by a field only that member has. */
type MemberWith<Union, Field extends PropertyKey> = Extract<Union, Record<Field, unknown>>;

const generatedNamedTypesMatch = {
  coreKind: true satisfies SameShape<GeneratedCoreKind, CoreKind>,
  inputFormat: true satisfies SameShape<GeneratedInputFormat, InputFormat>,
  exportFormat: true satisfies SameShape<GeneratedExportFormat, ExportFormat>,
  columnWithoutExactMatch: true satisfies SameShape<
    GeneratedColumnWithoutExactMatch,
    ColumnWithoutExactMatch
  >,
  dialectChangeReport: true satisfies SameShape<GeneratedDialectChangeReport, DialectChangeReport>,
  enumDetail: true satisfies SameShape<GeneratedEnumDetail, EnumDetail>,
  objectDetail: true satisfies Exact<GeneratedObjectDetail, ObjectDetail>,
  objectDetailKinds: true satisfies Exact<GeneratedObjectDetail["kind"], ObjectDetail["kind"]>,
  objectDetailTable: true satisfies SameShape<
    Extract<GeneratedObjectDetail, { kind: "table" }>,
    Extract<ObjectDetail, { kind: "table" }>
  >,
  objectDetailRelationship: true satisfies SameShape<
    Extract<GeneratedObjectDetail, { kind: "relationship" }>,
    Extract<ObjectDetail, { kind: "relationship" }>
  >,
  objectDetailGroup: true satisfies SameShape<
    Extract<GeneratedObjectDetail, { kind: "group" }>,
    Extract<ObjectDetail, { kind: "group" }>
  >,
  objectDetailNote: true satisfies SameShape<
    Extract<GeneratedObjectDetail, { kind: "note" }>,
    Extract<ObjectDetail, { kind: "note" }>
  >,
};

const generatedSessionTypesMatch = {
  helloPayload: true satisfies SameShape<HelloPayload, Payload<"hello">>,
  helloResult: true satisfies SameShape<HelloResult, Result<"hello">>,
  newPayload: true satisfies SameShape<NewPayload, Payload<"new">>,
  newSettings: true satisfies SameShape<NonNullable<NewPayload["settings"]>, Partial<Settings>>,
  newResult: true satisfies SameShape<NewResult, Result<"new">>,
  openPayload: true satisfies SameShape<OpenPayload, Payload<"open">>,
  openResult: true satisfies SameShape<OpenResult, Result<"open">>,
  closePayload: true satisfies SameShape<Empty, Payload<"close">>,
  closeResult: true satisfies SameShape<Empty, Result<"close">>,
  serializeFormat: true satisfies SameShape<SerializeFormat, Payload<"serialize">["format"]>,
  serializePayload: true satisfies SameShape<SerializePayload, Payload<"serialize">>,
  serializeResult: true satisfies SameShape<SerializeResult, Result<"serialize">>,
  statsPayload: true satisfies SameShape<Empty, Payload<"stats">>,
  statsResult: true satisfies SameShape<StatsResult, Result<"stats">>,
  summaryPayload: true satisfies SameShape<Empty, Payload<"diagram.summary">>,
  summaryResult: true satisfies SameShape<DiagramSummaryResult, Result<"diagram.summary">>,
  cancelPayload: true satisfies SameShape<CancelPayload, Payload<"cancel">>,
  cancelResult: true satisfies SameShape<Empty, Result<"cancel">>,
};

const generatedEditingTypesMatch = {
  applyPayload: true satisfies SameShape<ApplyPayload, Payload<"apply">>,
  applyResult: true satisfies SameShape<ApplyResult, Result<"apply">>,
  undoPayload: true satisfies SameShape<Empty, Payload<"undo">>,
  undoResult: true satisfies SameShape<UndoResult, Result<"undo">>,
  redoPayload: true satisfies SameShape<Empty, Payload<"redo">>,
  redoResult: true satisfies SameShape<RedoResult, Result<"redo">>,
};

const generatedViewingTypesMatch = {
  indexPayload: true satisfies SameShape<Empty, Payload<"index.get">>,
  indexResult: true satisfies SameShape<IndexGetResult, Result<"index.get">>,
  viewportPayload: true satisfies SameShape<ViewportSetPayload, Payload<"viewport.set">>,
  viewportResult: true satisfies SameShape<ViewportSetResult, Result<"viewport.set">>,
  objectPayload: true satisfies SameShape<ObjectGetPayload, Payload<"object.get">>,
  objectResult: true satisfies SameShape<ObjectGetResult, Result<"object.get">>,
  enumsPayload: true satisfies SameShape<Empty, Payload<"enums.get">>,
  enumsResult: true satisfies SameShape<EnumsGetResult, Result<"enums.get">>,
  renderPayload: true satisfies SameShape<RenderGetPayload, Payload<"render.get">>,
  renderResult: true satisfies SameShape<RenderGetResult, Result<"render.get">>,
  viewPayload: true satisfies SameShape<ViewSetPayload, Payload<"view.set">>,
  viewResult: true satisfies SameShape<Empty, Result<"view.set">>,
  searchPayload: true satisfies SameShape<SearchPayload, Payload<"search">>,
  searchMatchRule: true satisfies SameShape<
    SearchMatchRule,
    NonNullable<Payload<"search">["match"]>
  >,
  searchResult: true satisfies SameShape<SearchResult, Result<"search">>,
  searchMatch: true satisfies SameShape<SearchMatch, Result<"search">["matches"][number]>,
  searchMatchKind: true satisfies SameShape<
    SearchMatchKind,
    Result<"search">["matches"][number]["kind"]
  >,
};

const generatedImportExportTypesMatch = {
  parsePayload: true satisfies SameShape<ImportParsePayload, Payload<"import.parse">>,
  parseResult: true satisfies SameShape<ImportParseResult, Result<"import.parse">>,
  parseStats: true satisfies SameShape<ImportStats, Result<"import.parse">["stats"]>,
  parseWarning: true satisfies SameShape<ImportWarning, Result<"import.parse">["warnings"][number]>,
  parseSkipped: true satisfies SameShape<
    SkippedStatement,
    Result<"import.parse">["skipped"][number]
  >,
  applyPayload: true satisfies SameShape<ImportApplyPayload, Payload<"import.apply">>,
  applyConflictChoice: true satisfies SameShape<
    ImportConflictChoice,
    Payload<"import.apply">["on_conflict"]
  >,
  applyPosition: true satisfies SameShape<
    NonNullable<ImportApplyPayload["position"]>,
    NonNullable<Payload<"import.apply">["position"]>
  >,
  applyResult: true satisfies SameShape<ImportApplyResult, Result<"import.apply">>,
  discardPayload: true satisfies SameShape<ImportDiscardPayload, Payload<"import.discard">>,
  discardResult: true satisfies SameShape<Empty, Result<"import.discard">>,
  exportPayload: true satisfies SameShape<ExportPayload, Payload<"export">>,
  exportResult: true satisfies SameShape<ExportResult, Result<"export">>,
};

const generatedToolTypesMatch = {
  catalogPayload: true satisfies SameShape<CatalogGetPayload, Payload<"catalog.get">>,
  catalogResult: true satisfies SameShape<TypeCatalog, Result<"catalog.get">>,
  layoutPayload: true satisfies SameShape<LayoutAutoPayload, Payload<"layout.auto">>,
  layoutResult: true satisfies SameShape<LayoutAutoResult, Result<"layout.auto">>,
  validatePayload: true satisfies SameShape<Empty, Payload<"validate">>,
  validateResult: true satisfies SameShape<IssueList, Result<"validate">>,
  copyPayload: true satisfies SameShape<ClipboardCopyPayload, Payload<"clipboard.copy">>,
  copyResult: true satisfies SameShape<ClipboardCopyResult, Result<"clipboard.copy">>,
  diffPayload: true satisfies Exact<DiffPayload, Payload<"diff">>,
  diffFiles: true satisfies SameShape<
    MemberWith<DiffPayload, "base">,
    MemberWith<Payload<"diff">, "base">
  >,
  diffVersions: true satisfies SameShape<
    MemberWith<DiffPayload, "base_version">,
    MemberWith<Payload<"diff">, "base_version">
  >,
  diffResult: true satisfies SameShape<DiffResult, Result<"diff">>,
  dbmlGetPayload: true satisfies SameShape<Empty, Payload<"dbml.get">>,
  dbmlGetResult: true satisfies SameShape<DbmlGetResult, Result<"dbml.get">>,
  dbmlEditPayload: true satisfies SameShape<DbmlEditPayload, Payload<"dbml.edit">>,
  dbmlEditResult: true satisfies SameShape<DbmlEditResult, Result<"dbml.edit">>,
};

test("CR-03.13 the generated request types are exactly the hand-written ones", () => {
  const everyMatch = [
    generatedNamedTypesMatch,
    generatedSessionTypesMatch,
    generatedEditingTypesMatch,
    generatedViewingTypesMatch,
    generatedImportExportTypesMatch,
    generatedToolTypesMatch,
  ].flatMap((matches) => Object.values(matches));
  expect(everyMatch.every((matches) => matches)).toBe(true);
});
