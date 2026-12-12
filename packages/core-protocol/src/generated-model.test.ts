// Proves each model type ts-rs generates from the Rust core (`./generated/`) exactly the same as
// the hand-written one in `./model.ts` (CR-03.13). A mismatch is a compile error in
// `bun run check`, since `Exact` is `never` unless each type is assignable to the other.
import { expect, test } from "vitest";

import type { Exact } from "./exact";
import type { Check as GeneratedCheck } from "./generated/Check";
import type { Column as GeneratedColumn } from "./generated/Column";
import type { ColumnDefault as GeneratedColumnDefault } from "./generated/ColumnDefault";
import type { ColumnType as GeneratedColumnType } from "./generated/ColumnType";
import type { Diagram as GeneratedDiagram } from "./generated/Diagram";
import type { Dialect as GeneratedDialect } from "./generated/Dialect";
import type { Enum as GeneratedEnum } from "./generated/Enum";
import type { EnumValue as GeneratedEnumValue } from "./generated/EnumValue";
import type { FontSize as GeneratedFontSize } from "./generated/FontSize";
import type { Group as GeneratedGroup } from "./generated/Group";
import type { Identity as GeneratedIdentity } from "./generated/Identity";
import type { Index as GeneratedIndex } from "./generated/Index";
import type { IndexKind as GeneratedIndexKind } from "./generated/IndexKind";
import type { IndexPart as GeneratedIndexPart } from "./generated/IndexPart";
import type { Layout as GeneratedLayout } from "./generated/Layout";
import type { Meta as GeneratedMeta } from "./generated/Meta";
import type { Note as GeneratedNote } from "./generated/Note";
import type { Records as GeneratedRecords } from "./generated/Records";
import type { RecordValue as GeneratedRecordValue } from "./generated/RecordValue";
import type { ReferentialAction as GeneratedReferentialAction } from "./generated/ReferentialAction";
import type { Relationship as GeneratedRelationship } from "./generated/Relationship";
import type { RelationshipEnd as GeneratedRelationshipEnd } from "./generated/RelationshipEnd";
import type { RelationshipKind as GeneratedRelationshipKind } from "./generated/RelationshipKind";
import type { RelationshipLayout as GeneratedRelationshipLayout } from "./generated/RelationshipLayout";
import type { RelationshipRoute as GeneratedRelationshipRoute } from "./generated/RelationshipRoute";
import type { RelationshipStyle as GeneratedRelationshipStyle } from "./generated/RelationshipStyle";
import type { Schema as GeneratedSchema } from "./generated/Schema";
import type { SchemaSection as GeneratedSchemaSection } from "./generated/SchemaSection";
import type { Settings as GeneratedSettings } from "./generated/Settings";
import type { SortOrder as GeneratedSortOrder } from "./generated/SortOrder";
import type { Table as GeneratedTable } from "./generated/Table";
import type {
  Check,
  Column,
  ColumnType,
  Default,
  Diagram,
  Dialect,
  Enum,
  EnumValue,
  FontSize,
  Group,
  Index,
  IndexPart,
  Layout,
  Meta,
  Note,
  Records,
  RecordValue,
  ReferentialAction,
  Relationship,
  RelationshipEnd,
  RelationshipKind,
  RelationshipLayout,
  RelationshipRoute,
  RelationshipStyle,
  Schema,
  SchemaSection,
  Settings,
  SortOrder,
  Table,
} from "./model";

const generatedModelMatches = {
  dialect: true satisfies Exact<GeneratedDialect, Dialect>,
  diagram: true satisfies Exact<GeneratedDiagram, Diagram>,
  relationshipStyle: true satisfies Exact<GeneratedRelationshipStyle, RelationshipStyle>,
  settings: true satisfies Exact<GeneratedSettings, Settings>,
  meta: true satisfies Exact<GeneratedMeta, Meta>,
  schemaSection: true satisfies Exact<GeneratedSchemaSection, SchemaSection>,
  schema: true satisfies Exact<GeneratedSchema, Schema>,
  enumValue: true satisfies Exact<GeneratedEnumValue, EnumValue>,
  enum: true satisfies Exact<GeneratedEnum, Enum>,
  table: true satisfies Exact<GeneratedTable, Table>,
  columnType: true satisfies Exact<GeneratedColumnType, ColumnType>,
  columnDefault: true satisfies Exact<GeneratedColumnDefault, Default>,
  column: true satisfies Exact<GeneratedColumn, Column>,
  identity: true satisfies Exact<GeneratedIdentity | null, Column["identity"]>,
  sortOrder: true satisfies Exact<GeneratedSortOrder, SortOrder>,
  indexPart: true satisfies Exact<GeneratedIndexPart, IndexPart>,
  indexKind: true satisfies Exact<GeneratedIndexKind, Index["kind"]>,
  index: true satisfies Exact<GeneratedIndex, Index>,
  check: true satisfies Exact<GeneratedCheck, Check>,
  recordValue: true satisfies Exact<GeneratedRecordValue, RecordValue>,
  records: true satisfies Exact<GeneratedRecords, Records>,
  relationshipKind: true satisfies Exact<GeneratedRelationshipKind, RelationshipKind>,
  referentialAction: true satisfies Exact<GeneratedReferentialAction, ReferentialAction>,
  relationshipEnd: true satisfies Exact<GeneratedRelationshipEnd, RelationshipEnd>,
  relationship: true satisfies Exact<GeneratedRelationship, Relationship>,
  group: true satisfies Exact<GeneratedGroup, Group>,
  fontSize: true satisfies Exact<GeneratedFontSize, FontSize>,
  note: true satisfies Exact<GeneratedNote, Note>,
  layout: true satisfies Exact<GeneratedLayout, Layout>,
  relationshipLayout: true satisfies Exact<GeneratedRelationshipLayout, RelationshipLayout>,
  relationshipRoute: true satisfies Exact<GeneratedRelationshipRoute, RelationshipRoute>,
};

test("CR-03.13 every generated model type is exactly its hand-written type", () => {
  expect(Object.values(generatedModelMatches).every((matches) => matches)).toBe(true);
});
