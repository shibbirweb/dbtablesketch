// What compare mode's list says (VH-08.1): what an object is on each side, and each of its changed
// fields in words ("email renamed to email_address", "price: decimal(8,2) to decimal(10,2)").
// `fieldWords` has an entry for every field the core compares, which the type checker holds it to.
// Ids are looked up in the document of their own side.
import type {
  Check,
  Column,
  ColumnType,
  Default,
  Diagram,
  Enum,
  EnumValue,
  Group,
  Index,
  IndexPart,
  Note,
  Records,
  ReferentialAction,
  Relationship,
  RelationshipEnd,
  RequestResult,
  Table,
} from "@dbtablesketch/core-protocol";

import { kindLabel } from "#lib/features/canvas-ui/line-label.ts";
import { formatColumnType } from "#lib/features/tables-panel/column-types.ts";
import { compareListMessages as words } from "#lib/i18n/compare-list-messages.ts";
import { editorMessages } from "#lib/i18n/editor-messages.ts";
import { messages } from "#lib/i18n/en.ts";

import type { ListedObject } from "./change-list-rows.ts";
import {
  endName,
  noteName,
  shownNameIn,
  type Comparison,
  type DifferentObject,
} from "./compare-marks.ts";

type ObjectKind = DifferentObject["kind"];
type FieldChange = RequestResult<"diff">["changed"][number]["changes"][number];

type ObjectOfKind = {
  table: Table;
  column: Column;
  index: Index;
  check: Check;
  relationship: Relationship;
  enum: Enum;
  group: Group;
  note: Note;
};

/** The fields the core never lists: ids, looks, and lists whose objects are compared one by one. */
type UncomparedField = "id" | "color" | "font_size" | "columns" | "indexes" | "checks";

/** The fields of a kind that a change can name, with their values. */
type ComparedFields<Kind extends ObjectKind> = Omit<ObjectOfKind[Kind], UncomparedField> &
  (Kind extends "table" ? { column_order: string[] } : unknown);

/** An object as both sides have it, with what its ids are called there. */
type BothObjects<Kind extends ObjectKind> = {
  before: ObjectOfKind[Kind];
  after: ObjectOfKind[Kind];
  base: SideNames;
  other: SideNames;
  /** The table it is in; empty for what is in none. */
  tableId: string;
};

type FieldWords = {
  [Kind in ObjectKind]: {
    [Field in keyof ComparedFields<Kind>]-?: (
      before: ComparedFields<Kind>[Field],
      after: ComparedFields<Kind>[Field],
      objects: BothObjects<Kind>,
    ) => string[];
  };
};

/** What a cell of the list shows. */
export type SideText = { name: string; detail: string };

/** A longer value is cut around the first place where the two sides differ. */
const longestValue = 160;
const charactersBeforeDifference = 24;

/** The objects of one side by id, and what their ids are called. */
class SideNames {
  readonly #tables: ReadonlyMap<string, Table>;
  readonly #relationships: ReadonlyMap<string, Relationship>;
  readonly #enums: ReadonlyMap<string, Enum>;
  readonly #enumNames: ReadonlyMap<string, string>;
  readonly #document: Diagram;
  readonly #schema: Diagram["schema"];

  constructor(document: Diagram) {
    const { schema } = document;
    this.#document = document;
    this.#schema = schema;
    this.#tables = new Map(schema.tables.map((table) => [table.id, table]));
    this.#relationships = new Map(schema.relationships.map((line) => [line.id, line]));
    this.#enums = new Map(schema.enums.map((namedEnum) => [namedEnum.id, namedEnum]));
    this.#enumNames = new Map(schema.enums.map(({ id, name }) => [id, name]));
  }

  find<Kind extends ObjectKind>(object: ListedObject & { kind: Kind }): ObjectOfKind[Kind] | null {
    return (this.#find(object) ?? null) as ObjectOfKind[Kind] | null;
  }

  #find({ kind, id, table_id }: ListedObject): ObjectOfKind[ObjectKind] | undefined {
    const table = table_id === undefined ? undefined : this.#tables.get(table_id);
    const hasId = (object: { id: string }) => object.id === id;
    switch (kind) {
      case "table":
        return this.#tables.get(id);
      case "relationship":
        return this.#relationships.get(id);
      case "enum":
        return this.#enums.get(id);
      case "group":
        return this.#schema.groups.find(hasId);
      case "note":
        return this.#schema.notes.find(hasId);
      case "column":
        return table?.columns.find(hasId);
      case "index":
        return table?.indexes.find(hasId);
      case "check":
        return (
          table?.checks.find(hasId) ?? table?.columns.flatMap((column) => column.checks).find(hasId)
        );
    }
  }

  /** `decimal(10,2)`, as the canvas writes a type. */
  typeText(type: ColumnType): string {
    if ("enum_id" in type || type.values) {
      return formatColumnType(type, this.#enumNames);
    }
    const params = type.params.length > 0 ? `(${type.params.join(",")})` : "";
    return `${type.name}${params}${"[]".repeat(type.array_dims)}`;
  }

  groupName(groupId: string | null): string {
    return this.#schema.groups.find((group) => group.id === groupId)?.name ?? words.none;
  }

  schemaName(schemaId: string | null): string {
    return this.#schema.schemas.find((schema) => schema.id === schemaId)?.name ?? words.none;
  }

  tableName(tableId: string): string {
    return shownNameIn(this.#document, this.#tables.get(tableId));
  }

  end(end: RelationshipEnd): string {
    return endName(end, this.#tables.get(end.table_id), this.#document);
  }

  columnNames(tableId: string, columnIds: readonly string[]): string[] {
    const names = new Map(
      this.#tables.get(tableId)?.columns.map((column) => [column.id, column.name]),
    );
    return columnIds.map((columnId) => names.get(columnId) ?? "");
  }

  /** `user_id, created_at descending`. */
  indexParts(tableId: string, parts: readonly IndexPart[]): string {
    return parts
      .map((part) => {
        let partText: string;
        if ("expression" in part) {
          partText = part.expression;
        } else {
          const [columnName = ""] = this.columnNames(tableId, [part.column_id]);
          partText =
            part.length === undefined ? columnName : words.prefixLength(columnName, part.length);
        }
        return part.order === "desc" ? words.descending(partText) : partText;
      })
      .join(", ");
  }
}

/** Both texts from just before their first difference, when one is too long to show whole. */
function excerptsOf(before: string, after: string): [before: string, after: string] {
  if (before.length <= longestValue && after.length <= longestValue) {
    return [before, after];
  }
  const charactersBefore = [...before];
  const charactersAfter = [...after];
  let firstDifference = 0;
  while (
    firstDifference < charactersBefore.length &&
    charactersBefore[firstDifference] === charactersAfter[firstDifference]
  ) {
    firstDifference += 1;
  }
  const start = Math.max(0, firstDifference - charactersBeforeDifference);
  const excerptOf = (characters: string[]) =>
    `${start > 0 ? "..." : ""}${characters.slice(start, start + longestValue).join("")}${
      characters.length > start + longestValue ? "..." : ""
    }`;
  return [excerptOf(charactersBefore), excerptOf(charactersAfter)];
}

function shortened(text: string): string {
  return excerptsOf(text, "")[0];
}

/** `label: before to after`, also when both read the same. */
function fromTo(label: string, before: string, after: string): string[] {
  if (before === after) {
    return [words.replaced(label, shortened(after))];
  }
  return [words.fromTo(label, ...excerptsOf(before, after))];
}

const plain = (label: string) => (before: string | null, after: string | null) =>
  fromTo(label, before || words.none, after || words.none);

const yesOrNo = (label: string) => (before: boolean, after: boolean) =>
  fromTo(label, before ? words.yes : words.no, after ? words.yes : words.no);

/** Free text, in quotes, so that where it ends is clear. */
const freeText = (label: string) => (before: string, after: string) => {
  const [beforeText, afterText] = excerptsOf(before, after).map((text) =>
    text === "" ? words.none : words.quoted(text),
  ) as [string, string];
  return [words.fromTo(label, beforeText, afterText)];
};

function nameWords(before: string | null, after: string | null): string[] {
  if (!before) {
    return after ? [words.named(after)] : [];
  }
  return [after ? words.renamed(before, after) : words.nameRemoved(before)];
}

const groupWords = (
  before: string | null,
  after: string | null,
  { base, other }: { base: SideNames; other: SideNames },
) => fromTo(words.fields.group, base.groupName(before), other.groupName(after));

const schemaWords = (
  before: string | null,
  after: string | null,
  { base, other }: { base: SideNames; other: SideNames },
) => fromTo(words.fields.schema, base.schemaName(before), other.schemaName(after));

const actionWords =
  (label: string) => (before: ReferentialAction | null, after: ReferentialAction | null) => {
    const actionText = (action: ReferentialAction | null) =>
      action === null ? messages.referentialDefault : messages.referentialActions[action];
    return fromTo(label, actionText(before), actionText(after));
  };

/** A default as SQL writes it, so an empty text and a word such as NULL are told apart. */
function defaultText(value: Default | null): string {
  if (value === null) {
    return words.none;
  }
  if (value.kind === "null") {
    return "NULL";
  }
  return value.kind === "string" ? `'${value.value.replaceAll("'", "''")}'` : String(value.value);
}

function recordsWords(before: Records | null, after: Records | null): string[] {
  const rowsText = (records: Records | null) =>
    records === null ? words.none : words.rowCount(records.rows.length);
  return rowsText(before) === rowsText(after)
    ? [words.sampleDataEdited(rowsText(after))]
    : fromTo(words.fields.sampleData, rowsText(before), rowsText(after));
}

/** Which values came, went, moved or have another comment. */
function enumValuesWords(before: EnumValue[], after: EnumValue[]): string[] {
  const namesOf = (values: EnumValue[]) => values.map(({ name }) => name);
  const beforeByName = new Map(before.map((value) => [value.name, value]));
  const afterNames = new Set(namesOf(after));
  const added = namesOf(after).filter((name) => !beforeByName.has(name));
  const removed = namesOf(before).filter((name) => !afterNames.has(name));
  const keptBefore = namesOf(before).filter((name) => afterNames.has(name));
  const keptAfter = namesOf(after).filter((name) => beforeByName.has(name));
  const lines: string[] = [];
  if (added.length > 0) {
    lines.push(words.valuesAdded(shortened(added.join(", "))));
  }
  if (removed.length > 0) {
    lines.push(words.valuesRemoved(shortened(removed.join(", "))));
  }
  if (keptBefore.some((name, position) => name !== keptAfter[position])) {
    lines.push(words.valuesReordered(shortened(namesOf(after).join(", "))));
  }
  for (const { name, comment } of after) {
    const commentBefore = beforeByName.get(name)?.comment;
    if (commentBefore !== undefined && commentBefore !== comment) {
      lines.push(...freeText(words.commentOfValue(name))(commentBefore, comment));
    }
  }
  return lines.length > 0
    ? lines
    : fromTo(words.fields.values, namesOf(before).join(", "), namesOf(after).join(", "));
}

const { fields } = words;

const fieldWords: FieldWords = {
  table: {
    name: nameWords,
    alias: plain(fields.alias),
    comment: freeText(fields.comment),
    schema_id: schemaWords,
    group_id: groupWords,
    records: recordsWords,
    column_order: (before, after, { base, other, after: table }) =>
      fromTo(
        fields.columnOrder,
        base.columnNames(table.id, before).join(", "),
        other.columnNames(table.id, after).join(", "),
      ),
  },
  column: {
    name: nameWords,
    type: (before, after, { base, other, after: column }) =>
      fromTo(column.name, base.typeText(before), other.typeText(after)),
    nullable: yesOrNo(fields.nullable),
    primary_key: yesOrNo(fields.primaryKey),
    unique: yesOrNo(fields.unique),
    auto_increment: yesOrNo(fields.autoIncrement),
    identity: (before, after) => {
      const identityText = (identity: Column["identity"]) =>
        identity === null ? words.none : words.identity(identity.seed, identity.increment);
      return fromTo(fields.identity, identityText(before), identityText(after));
    },
    unsigned: yesOrNo(fields.unsigned),
    default: (before, after) => fromTo(fields.default, defaultText(before), defaultText(after)),
    comment: freeText(fields.comment),
  },
  index: {
    name: nameWords,
    kind: (before, after) =>
      fromTo(fields.indexKind, words.indexKinds[before], words.indexKinds[after]),
    method: plain(fields.indexMethod),
    parts: (before, after, { base, other, tableId }) =>
      fromTo(fields.indexParts, base.indexParts(tableId, before), other.indexParts(tableId, after)),
    comment: freeText(fields.comment),
  },
  check: {
    name: nameWords,
    expression: plain(fields.expression),
  },
  relationship: {
    name: nameWords,
    kind: (before, after) => fromTo(fields.relationshipKind, kindLabel(before), kindLabel(after)),
    from: (before, after, { base, other }) =>
      fromTo(fields.foreignKey, base.end(before), other.end(after)),
    to: (before, after, { base, other }) =>
      fromTo(fields.references, base.end(before), other.end(after)),
    from_optional: (before, after, { other, after: line }) =>
      yesOrNo(words.endOptional(other.tableName(line.from.table_id)))(before, after),
    to_optional: (before, after, { other, after: line }) =>
      yesOrNo(words.endOptional(other.tableName(line.to.table_id)))(before, after),
    on_delete: actionWords(fields.onDelete),
    on_update: actionWords(fields.onUpdate),
    comment: freeText(fields.comment),
  },
  enum: {
    name: nameWords,
    schema_id: schemaWords,
    values: enumValuesWords,
    comment: freeText(fields.comment),
  },
  group: {
    name: nameWords,
    comment: freeText(fields.comment),
  },
  note: {
    name: nameWords,
    content: freeText(fields.text),
    group_id: groupWords,
  },
};

/** Any value without JSON's signs, for a field this version has no words for. */
function unknownValueText(value: unknown): string {
  if (value === null || value === undefined || value === "") {
    return words.none;
  }
  if (typeof value === "boolean") {
    return value ? words.yes : words.no;
  }
  if (typeof value !== "object") {
    return String(value);
  }
  return Array.isArray(value)
    ? value.map(unknownValueText).join(", ")
    : Object.entries(value)
        .map(([field, fieldValue]) => `${fieldLabel(field)} ${unknownValueText(fieldValue)}`)
        .join(", ");
}

const fieldLabel = (field: string) => field.replaceAll("_", " ");

export type ChangeWords = {
  /** What an object is on a side; null when the side does not have it. */
  sideText: (object: ListedObject, side: "base" | "other") => SideText | null;
  /** A line for each thing that changed in an object both sides have. */
  changeLines: (object: DifferentObject) => string[];
};

export function createChangeWords({
  base,
  other,
}: Pick<Comparison, "base" | "other">): ChangeWords {
  const names = { base: new SideNames(base), other: new SideNames(other) };

  function sideText(object: ListedObject, side: "base" | "other"): SideText | null {
    const text = wholeSideText(object, names[side]);
    return text && { name: shortened(text.name), detail: shortened(text.detail) };
  }

  function changeLines(object: DifferentObject): string[] {
    const changes = "changes" in object ? (object.changes as FieldChange[]) : [];
    const before = names.base.find(object);
    const after = names.other.find(object);
    if (!before || !after) {
      return [];
    }
    const objects = { before, after, ...names, tableId: object.table_id ?? "" };
    const wordsByField = fieldWords[object.kind] as Record<
      string,
      ((before: unknown, after: unknown, both: typeof objects) => string[]) | undefined
    >;
    // A rename comes first: the lines after it use the new name.
    return changes
      .toSorted((first, second) => Number(second.field === "name") - Number(first.field === "name"))
      .flatMap(
        (change) =>
          wordsByField[change.field]?.(change.before, change.after, objects) ??
          fromTo(
            fieldLabel(change.field),
            unknownValueText(change.before),
            unknownValueText(change.after),
          ),
      );
  }

  return { sideText, changeLines };
}

function wholeSideText(object: ListedObject, names: SideNames): SideText | null {
  const { unnamed, ends } = editorMessages.versionHistory.compare;
  const { kind, table_id: tableId = "" } = object;
  switch (kind) {
    case "table": {
      const table = names.find({ ...object, kind });
      return (
        table && {
          name: names.tableName(table.id),
          detail: words.columnCount(table.columns.length),
        }
      );
    }
    case "column": {
      const column = names.find({ ...object, kind });
      return column && { name: column.name, detail: names.typeText(column.type) };
    }
    case "index": {
      const index = names.find({ ...object, kind });
      return (
        index && { name: index.name || unnamed, detail: names.indexParts(tableId, index.parts) }
      );
    }
    case "check": {
      const check = names.find({ ...object, kind });
      return check && { name: check.name || unnamed, detail: check.expression };
    }
    case "relationship": {
      const line = names.find({ ...object, kind });
      if (!line) {
        return null;
      }
      const lineEnds = ends(names.end(line.from), names.end(line.to));
      return line.name ? { name: line.name, detail: lineEnds } : { name: lineEnds, detail: "" };
    }
    case "enum": {
      const namedEnum = names.find({ ...object, kind });
      return (
        namedEnum && {
          name: namedEnum.name,
          detail: namedEnum.values.map(({ name }) => name).join(", "),
        }
      );
    }
    case "group": {
      const group = names.find({ ...object, kind });
      return group && { name: group.name, detail: "" };
    }
    case "note": {
      const note = names.find({ ...object, kind });
      return note && { name: noteName(note.content), detail: "" };
    }
  }
}
