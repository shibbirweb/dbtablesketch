// Proves the render, catalog, event and envelope types ts-rs generates from the Rust core
// (`./generated/`) exactly the same as the hand-written ones in `./render.ts`, `./catalog.ts`,
// `./events.ts`, `./envelope.ts` and `TextChange` in `./requests.ts` (CR-03.13). A mismatch is
// a compile error in `bun run check`. `Exact` alone lets a type with an extra optional field pass
// (each type is still assignable to the other), so every pair is also compared by its field names.
import { expect, test } from "vitest";

import type { CatalogType, TypeAttribute, TypeCatalog, TypeFamily, TypeParam } from "./catalog";
import type { ErrorCode, ProtocolError } from "./envelope";
import type { EventMap, Issue, IssueList, SuggestedLink } from "./events";
import type { Exact } from "./exact";
import type { CatalogType as GeneratedCatalogType } from "./generated/CatalogType";
import type { ChangedEvent as GeneratedChangedEvent } from "./generated/ChangedEvent";
import type { ColumnRender as GeneratedColumnRender } from "./generated/ColumnRender";
import type { CoreFailure as GeneratedCoreFailure } from "./generated/CoreFailure";
import type { DbmlDiagnostic as GeneratedDbmlDiagnostic } from "./generated/DbmlDiagnostic";
import type { DbmlDiagnosticsEvent as GeneratedDbmlDiagnosticsEvent } from "./generated/DbmlDiagnosticsEvent";
import type { DbmlEditsEvent as GeneratedDbmlEditsEvent } from "./generated/DbmlEditsEvent";
import type { Detail as GeneratedDetail } from "./generated/Detail";
import type { DirtyStatus as GeneratedDirtyStatus } from "./generated/DirtyStatus";
import type { ErrorCode as GeneratedErrorCode } from "./generated/ErrorCode";
import type { GroupRender as GeneratedGroupRender } from "./generated/GroupRender";
import type { HistoryStatus as GeneratedHistoryStatus } from "./generated/HistoryStatus";
import type { IndexEntry as GeneratedIndexEntry } from "./generated/IndexEntry";
import type { IndexEntryKind as GeneratedIndexEntryKind } from "./generated/IndexEntryKind";
import type { IndexRender as GeneratedIndexRender } from "./generated/IndexRender";
import type { Issue as GeneratedIssue } from "./generated/Issue";
import type { IssueList as GeneratedIssueList } from "./generated/IssueList";
import type { LogEvent as GeneratedLogEvent } from "./generated/LogEvent";
import type { LogLevel as GeneratedLogLevel } from "./generated/LogLevel";
import type { NoteRender as GeneratedNoteRender } from "./generated/NoteRender";
import type { ProgressEvent as GeneratedProgressEvent } from "./generated/ProgressEvent";
import type { Rect as GeneratedRect } from "./generated/Rect";
import type { RelationshipEndRender as GeneratedRelationshipEndRender } from "./generated/RelationshipEndRender";
import type { RelationshipRender as GeneratedRelationshipRender } from "./generated/RelationshipRender";
import type { RenderData as GeneratedRenderData } from "./generated/RenderData";
import type { SchemaCounts as GeneratedSchemaCounts } from "./generated/SchemaCounts";
import type { Scope as GeneratedScope } from "./generated/Scope";
import type { SuggestedLink as GeneratedSuggestedLink } from "./generated/SuggestedLink";
import type { TableRender as GeneratedTableRender } from "./generated/TableRender";
import type { TextChange as GeneratedTextChange } from "./generated/TextChange";
import type { TypeAttribute as GeneratedTypeAttribute } from "./generated/TypeAttribute";
import type { TypeCatalog as GeneratedTypeCatalog } from "./generated/TypeCatalog";
import type { TypeFamily as GeneratedTypeFamily } from "./generated/TypeFamily";
import type { TypeParam as GeneratedTypeParam } from "./generated/TypeParam";
import type {
  ColumnRender,
  Detail,
  GroupRender,
  IndexEntry,
  NoteRender,
  ObjectKind,
  Rect,
  RelationshipRender,
  RenderData,
  Scope,
  TableRender,
} from "./render";
import type { TextChange } from "./requests";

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

/** A generated render struct with the `kind` tag the generated `RenderData` adds to it. */
type Tagged<Kind extends string, Render> = { kind: Kind } & Render;

const generatedRenderTypesMatch = {
  objectKind: true satisfies SameShape<GeneratedIndexEntryKind, ObjectKind>,
  indexEntry: true satisfies SameShape<GeneratedIndexEntry, IndexEntry>,
  rect: true satisfies SameShape<GeneratedRect, Rect>,
  detail: true satisfies SameShape<GeneratedDetail, Detail>,
  scope: true satisfies Exact<GeneratedScope, Scope>,
  scopeIds: true satisfies SameShape<Exclude<GeneratedScope, string>, Exclude<Scope, string>>,
  columnRender: true satisfies SameShape<GeneratedColumnRender, ColumnRender>,
  tableRender: true satisfies SameShape<Tagged<"table", GeneratedTableRender>, TableRender>,
  indexRender: true satisfies SameShape<GeneratedIndexRender, TableRender["indexes"][number]>,
  relationshipRender: true satisfies SameShape<
    Tagged<"relationship", GeneratedRelationshipRender>,
    RelationshipRender
  >,
  relationshipFrom: true satisfies SameShape<
    GeneratedRelationshipEndRender,
    RelationshipRender["from"]
  >,
  relationshipTo: true satisfies SameShape<
    GeneratedRelationshipEndRender,
    RelationshipRender["to"]
  >,
  groupRender: true satisfies SameShape<Tagged<"group", GeneratedGroupRender>, GroupRender>,
  noteRender: true satisfies SameShape<Tagged<"note", GeneratedNoteRender>, NoteRender>,
  renderData: true satisfies Exact<GeneratedRenderData, RenderData>,
  renderKinds: true satisfies Exact<GeneratedRenderData["kind"], RenderData["kind"]>,
};

const generatedCatalogTypesMatch = {
  typeFamily: true satisfies SameShape<GeneratedTypeFamily, TypeFamily>,
  typeAttribute: true satisfies SameShape<GeneratedTypeAttribute, TypeAttribute>,
  typeParam: true satisfies SameShape<GeneratedTypeParam, TypeParam>,
  catalogType: true satisfies SameShape<GeneratedCatalogType, CatalogType>,
  typeCatalog: true satisfies SameShape<GeneratedTypeCatalog, TypeCatalog>,
};

const generatedEventTypesMatch = {
  suggestedLink: true satisfies SameShape<GeneratedSuggestedLink, SuggestedLink>,
  issue: true satisfies SameShape<GeneratedIssue, Issue>,
  issueList: true satisfies SameShape<GeneratedIssueList, IssueList>,
  changed: true satisfies SameShape<GeneratedChangedEvent, EventMap["changed"]>,
  changedCounts: true satisfies SameShape<
    GeneratedSchemaCounts,
    NonNullable<EventMap["changed"]["counts"]>
  >,
  history: true satisfies SameShape<GeneratedHistoryStatus, EventMap["history"]>,
  issues: true satisfies SameShape<GeneratedIssueList, EventMap["issues"]>,
  dirty: true satisfies SameShape<GeneratedDirtyStatus, EventMap["dirty"]>,
  progress: true satisfies SameShape<GeneratedProgressEvent, EventMap["progress"]>,
  log: true satisfies SameShape<GeneratedLogEvent, EventMap["log"]>,
  logLevel: true satisfies SameShape<GeneratedLogLevel, EventMap["log"]["level"]>,
  dbmlEdits: true satisfies SameShape<GeneratedDbmlEditsEvent, EventMap["dbml.edits"]>,
  textChange: true satisfies SameShape<GeneratedTextChange, TextChange>,
  dbmlDiagnostics: true satisfies SameShape<
    GeneratedDbmlDiagnosticsEvent,
    EventMap["dbml.diagnostics"]
  >,
  dbmlDiagnostic: true satisfies SameShape<
    GeneratedDbmlDiagnostic,
    EventMap["dbml.diagnostics"]["errors"][number]
  >,
};

const generatedEnvelopeTypesMatch = {
  errorCode: true satisfies SameShape<GeneratedErrorCode, ErrorCode>,
  protocolError: true satisfies SameShape<GeneratedCoreFailure, ProtocolError>,
};

test("CR-03.13 the generated render, catalog, event and envelope types are exactly the hand-written ones", () => {
  const everyMatch = [
    generatedRenderTypesMatch,
    generatedCatalogTypesMatch,
    generatedEventTypesMatch,
    generatedEnvelopeTypesMatch,
  ].flatMap((matches) => Object.values(matches));
  expect(everyMatch.every((matches) => matches)).toBe(true);
});
