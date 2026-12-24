// The diagram document (docs/plans/06-data-model.md). Field names are snake_case because they
// are the JSON file format. The types are generated with ts-rs from the Rust core's model
// (`crates/dbtablesketch-core/src/model/`) into `./generated/` (CR-03.13): change the Rust types,
// then run `bun scripts/ci/generated-protocol-types.ts --write`. Only the string aliases and
// `WithDefaults` are written here.

/** UUIDv7 string (06-data-model.md, IDs). */
export type Id = string;

/** CSS hex color such as `#3b82f6`. */
export type Color = string;

/** One of the 8 note palette names (SN-02); the names are fixed with the theme tokens in Phase 1. */
export type NoteColor = string;

export type { Check } from "./generated/Check";
export type { CodeRelationships } from "./generated/CodeRelationships";
export type { Column } from "./generated/Column";
export type { ColumnDefault as Default } from "./generated/ColumnDefault";
export type { ColumnType } from "./generated/ColumnType";
export type { Diagram } from "./generated/Diagram";
export type { Dialect } from "./generated/Dialect";
export type { Enum } from "./generated/Enum";
export type { EnumValue } from "./generated/EnumValue";
export type { FontSize } from "./generated/FontSize";
export type { Group } from "./generated/Group";
export type { Index } from "./generated/Index";
export type { IndexPart } from "./generated/IndexPart";
export type { Layout } from "./generated/Layout";
export type { Meta } from "./generated/Meta";
export type { Note } from "./generated/Note";
export type { Records } from "./generated/Records";
export type { RecordValue } from "./generated/RecordValue";
export type { ReferentialAction } from "./generated/ReferentialAction";
export type { Relationship } from "./generated/Relationship";
export type { RelationshipEnd } from "./generated/RelationshipEnd";
export type { RelationshipKind } from "./generated/RelationshipKind";
export type { RelationshipLayout } from "./generated/RelationshipLayout";
export type { RelationshipRoute } from "./generated/RelationshipRoute";
export type { RelationshipStyle } from "./generated/RelationshipStyle";
export type { Schema } from "./generated/Schema";
export type { SchemaSection } from "./generated/SchemaSection";
export type { Settings } from "./generated/Settings";
export type { SortOrder } from "./generated/SortOrder";
export type { Table } from "./generated/Table";

/** Makes every field optional except the listed ones: new objects omit fields that have defaults. */
export type WithDefaults<T, Required extends keyof T> = Partial<T> & Pick<T, Required>;
