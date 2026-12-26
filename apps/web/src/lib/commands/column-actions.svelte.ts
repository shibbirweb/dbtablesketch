// Column actions for the editor (CO-01 to CO-19): each one is a `session.apply` with core
// operations, so it is one undo step and the UI never edits the document (D14). The Tables
// list, the canvas and the shortcuts call these. Actions take the table as the panels read it
// with `object.get`, so they know its columns, indexes and the column's current fields.
import type {
  Column,
  ColumnType,
  Default,
  EnumValue,
  Id,
  Operation,
  Table,
  TypeAttribute,
} from "@dbtablesketch/core-protocol";
import { getContext, setContext } from "svelte";

import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { newObjectId } from "#lib/core";
import { keyTypeOperations, type ColumnKeyType } from "#lib/features/tables-panel/column-keys.ts";
import {
  catalogTypeOf,
  parseTypeText,
  typeSupports,
} from "#lib/features/tables-panel/column-type-text.ts";
import {
  isAddedAtTop,
  missingTemplateColumns,
  templateRulesOf,
  templateUndoLabel,
  type ColumnTemplateName,
} from "#lib/features/tables-panel/column-templates.ts";
import { hasIdentityColumn, type Identity } from "#lib/features/tables-panel/identity-rules.ts";
import { inferDefault } from "#lib/features/tables-panel/default-values.ts";
import { stopCountingOperations } from "#lib/features/tables-panel/sqlite-rules.ts";
import { messages } from "#lib/i18n/en.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { DiagramEnums } from "#lib/state/diagram-enums.svelte.ts";
import type { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
import type { SelectionState } from "#lib/state/selection-state.svelte.ts";
import type { TypeCatalogState } from "#lib/state/type-catalog.svelte.ts";

import { applyEdit, isSchemaEditable } from "./apply-edit.ts";
import type { SchemaPause } from "./schema-pause.ts";

const labels = messages.columnEditing.labels;
const contextKey = Symbol("column-actions");

type Dependencies = {
  session: CoreSession;
  index: DiagramIndex;
  selection: SelectionState;
  catalog: TypeCatalogState;
  namedEnums: DiagramEnums;
  isEditable: () => boolean;
  /** Why the schema cannot change now though the diagram can (CM-04.7). */
  schemaPause?: SchemaPause;
};

/** Attributes a type change clears when the new type does not take them (CO-15.1). */
const typeAttributes: { attribute: TypeAttribute & ("auto_increment" | "unsigned") }[] = [
  { attribute: "auto_increment" },
  { attribute: "unsigned" },
];

function sameType(first: ColumnType, second: ColumnType): boolean {
  return JSON.stringify(first) === JSON.stringify(second);
}

function enumValue(name: string, comment = ""): EnumValue {
  return { name, comment };
}

function nameKey(name: string): string {
  return name.trim().toLowerCase();
}

export class ColumnActions {
  /** A column whose name field in the Tables list should take focus with its text selected. */
  columnNameToFocus = $state<Id | null>(null);
  readonly #dependencies: Dependencies;

  constructor(dependencies: Dependencies) {
    this.#dependencies = dependencies;
  }

  /** Whether the schema can be changed here now. */
  get isEditable(): boolean {
    return isSchemaEditable(this.#dependencies);
  }

  #apply(label: string, operations: Operation[], tableId: Id): Promise<boolean> {
    return applyEdit(this.#dependencies, label, operations, tableId);
  }

  /**
   * The operations with, on a SQLite diagram, auto increment switched off on a column whose type
   * or key change means it can no longer count (D19, DB-10.4).
   */
  #withCountersStopped(table: Table, operations: Operation[]): Operation[] {
    return this.#dependencies.session.dialect === "sqlite"
      ? [...operations, ...stopCountingOperations(table, operations)]
      : operations;
  }

  async #table(tableId: Id): Promise<Table | null> {
    const detail = await this.#dependencies.session.objectDetail(tableId).catch(() => null);
    return detail?.kind === "table" ? detail.table : null;
  }

  /** The table Ctrl/Cmd+Enter adds to: the selected table, else the one edited last (CO-01). */
  targetTableId(): Id | null {
    const { index, selection } = this.#dependencies;
    const selected = selection.primaryId;
    if (selected && index.get(selected)?.kind === "table") {
      return selected;
    }
    const lastEdited = selection.lastEditedTableId;
    return lastEdited && index.get(lastEdited)?.kind === "table" ? lastEdited : null;
  }

  /**
   * Adds a column with a unique `column_N` name and the diagram's default type (CO-18.2), at
   * the bottom or at `position`, highlights it and focuses its name (CO-01.1).
   */
  async addColumn(tableId: Id, position?: number): Promise<Id | null> {
    const table = await this.#table(tableId);
    if (!table) {
      return null;
    }
    const taken = table.columns.map((column) => nameKey(column.name));
    let number = table.columns.length + 1;
    while (taken.includes(`column_${number}`)) {
      number += 1;
    }
    const columnName = `column_${number}`;
    const columnId = newObjectId();
    const isAdded = await this.#apply(
      labels.add(columnName, table.name),
      [
        {
          op: "column.add",
          table_id: tableId,
          ...(position === undefined ? {} : { index: position }),
          column: { id: columnId, name: columnName },
        },
      ],
      tableId,
    );
    if (!isAdded) {
      return null;
    }
    this.#dependencies.selection.selectColumn(tableId, columnId);
    this.columnNameToFocus = columnId;
    this.#dependencies.session.announcer.say(messages.columnEditing.added(columnName, table.name));
    return columnId;
  }

  /** Ctrl/Cmd+Enter anywhere: a column at the bottom of the selected or last edited table. */
  async addColumnToTargetTable(): Promise<Id | null> {
    const tableId = this.targetTableId();
    return tableId ? this.addColumn(tableId) : null;
  }

  /**
   * A column template from the Templates menu (CO-21.1): the template's columns the table does
   * not have yet, in the diagram's types, as one undo step. The id key goes first and takes the
   * primary key from any other column, as in the design preview. Returns how many were added, so
   * none (the table has them all) shows the "already there" message. A SQL Server table that has
   * an identity column keeps it, and the id key is added without counting (CO-07.4).
   */
  async addTemplateColumns(tableId: Id, template: ColumnTemplateName): Promise<number> {
    const table = await this.#table(tableId);
    if (!table) {
      return 0;
    }
    const newColumns = missingTemplateColumns(
      template,
      templateRulesOf(this.#dependencies.session.dialect),
      table.columns.map((column) => column.name),
    );
    if (newColumns.length === 0) {
      return 0;
    }
    const isAtTop = isAddedAtTop(template);
    const operations: Operation[] = [];
    if (newColumns.some((column) => column.isPrimaryKey)) {
      for (const column of table.columns) {
        if (column.primary_key) {
          operations.push({ op: "column.update", id: column.id, set: { primary_key: false } });
        }
      }
      for (const tableIndex of table.indexes) {
        if (tableIndex.kind === "primary") {
          operations.push({ op: "index.delete", id: tableIndex.id });
        }
      }
    }
    const allOperations = this.#withCountersStopped(table, operations);
    const canCount =
      this.#dependencies.session.dialect !== "sqlserver" || !hasIdentityColumn(table);
    newColumns.forEach((column, columnPosition) => {
      allOperations.push({
        op: "column.add",
        table_id: tableId,
        ...(isAtTop ? { index: columnPosition } : {}),
        column: {
          id: newObjectId(),
          name: column.name,
          type: { name: column.type, params: [], array_dims: 0 },
          nullable: column.isNullable,
          primary_key: column.isPrimaryKey,
          unsigned: column.isUnsigned,
          auto_increment: column.isAutoIncrement && canCount,
          default:
            column.defaultFunction === null
              ? null
              : { kind: "expression", value: column.defaultFunction },
        },
      });
    });
    const label = templateUndoLabel(newColumns, table.name);
    const isAdded = await this.#apply(label, allOperations, tableId);
    if (!isAdded) {
      return 0;
    }
    this.#dependencies.session.announcer.say(label);
    return newColumns.length;
  }

  /**
   * Renames a column. An empty name keeps the old one; a name another column of the table has is
   * refused with a message. Returns whether the name changed.
   */
  async renameColumn(table: Table, column: Column, columnName: string): Promise<boolean> {
    const wanted = columnName.trim();
    if (wanted === "" || wanted === column.name) {
      return false;
    }
    const isTaken = table.columns.some(
      (other) => other.id !== column.id && nameKey(other.name) === nameKey(wanted),
    );
    if (isTaken) {
      toast.error(messages.columnEditing.nameTaken(wanted, table.name));
      return false;
    }
    return this.#apply(
      labels.change(table.name, column.name),
      [{ op: "column.update", id: column.id, set: { name: wanted } }],
      table.id,
    );
  }

  /**
   * Changes the type from typed text (CO-03): aliases become the catalog name, params are kept or
   * defaulted (CO-18.1), and attributes the new type does not take are cleared in the same step
   * (CO-15.1). Enum and set values stay when the new type takes values too. On PostgreSQL an
   * enum's name links the column to that enum, and `enum` makes a new named enum,
   * `<table>_<column>` (CO-09.5), in the same step.
   */
  async setColumnType(table: Table, column: Column, typeText: string): Promise<boolean> {
    const catalog = this.#dependencies.catalog.catalog;
    const parsed = parseTypeText(typeText, catalog);
    if (!parsed) {
      return false;
    }
    let type: ColumnType = parsed;
    const operations: Operation[] = [];
    let label = labels.change(table.name, column.name);
    const oldValues = "name" in column.type ? column.type.values : undefined;
    const namedEnum =
      catalog?.dialect === "postgresql" && "name" in parsed
        ? this.#dependencies.namedEnums.named(parsed.name)
        : undefined;
    if (namedEnum) {
      type = { enum_id: namedEnum.id, array_dims: parsed.array_dims };
    } else if (catalog?.dialect === "postgresql" && "name" in parsed && parsed.name === "enum") {
      const enumId = newObjectId();
      const enumName = this.#uniqueEnumName(`${table.name}_${column.name}`);
      const values = parsed.values?.length ? parsed.values : (oldValues ?? []);
      operations.push({
        op: "enum.add",
        enum: {
          id: enumId,
          schema_id: null,
          name: enumName,
          values: values.map((value) => enumValue(value)),
          comment: "",
        },
      });
      type = { enum_id: enumId, array_dims: parsed.array_dims };
      label = labels.enumAdded(enumName, table.name, column.name);
    } else if ("name" in type && type.values?.length === 0 && oldValues) {
      type = { ...type, values: oldValues };
    }
    if (sameType(type, column.type)) {
      return false;
    }
    const set: Partial<Column> = { type };
    // Cleared whatever the column shows now: an attribute just switched on may not have reached
    // this column object yet (CO-15.1).
    for (const { attribute } of typeAttributes) {
      if (!typeSupports(catalog, type, attribute)) {
        set[attribute] = false;
      }
    }
    operations.push({ op: "column.update", id: column.id, set });
    const isChanged = await this.#apply(
      label,
      this.#withCountersStopped(table, operations),
      table.id,
    );
    if (isChanged && operations.length > 1) {
      await this.#dependencies.namedEnums.whenLoaded();
    }
    return isChanged;
  }

  /** `<table>_<column>`, with a number added while another enum has the name (CO-09.5). */
  #uniqueEnumName(baseName: string): string {
    const { namedEnums } = this.#dependencies;
    let enumName = baseName;
    let number = 2;
    while (namedEnums.named(enumName)) {
      enumName = `${baseName}_${number}`;
      number += 1;
    }
    return enumName;
  }

  async setNullable(table: Table, column: Column, isNullable: boolean): Promise<void> {
    await this.#apply(
      labels.change(table.name, column.name),
      [{ op: "column.update", id: column.id, set: { nullable: isNullable } }],
      table.id,
    );
  }

  /** Primary key, Unique, Index or None, by the canonical key rule (CO-02.3). */
  async setKeyType(table: Table, column: Column, keyType: ColumnKeyType): Promise<void> {
    const operations = keyTypeOperations(table, column, keyType, newObjectId);
    if (operations.length > 0) {
      await this.#apply(
        labels.change(table.name, column.name),
        this.#withCountersStopped(table, operations),
        table.id,
      );
    }
  }

  /** The default value with its kind read from the text (CO-05); empty removes it. */
  async setDefault(table: Table, column: Column, defaultText: string): Promise<void> {
    const catalog = this.#dependencies.catalog.catalog;
    const family = catalogTypeOf(catalog, column.type)?.family;
    const value: Default | null = inferDefault(defaultText, family, catalog);
    if (JSON.stringify(value) === JSON.stringify(column.default)) {
      return;
    }
    await this.#apply(
      labels.attributes(table.name, column.name),
      [{ op: "column.update", id: column.id, set: { default: value } }],
      table.id,
    );
  }

  /** Returns whether the core took it: a second identity is refused with a message (CO-07.4). */
  setAutoIncrement(table: Table, column: Column, isOn: boolean): Promise<boolean> {
    return this.#apply(
      labels.attributes(table.name, column.name),
      [{ op: "column.update", id: column.id, set: { auto_increment: isOn } }],
      table.id,
    );
  }

  /** A SQL Server identity column's seed and increment, as one undo step (CO-07.2). */
  setIdentity(table: Table, column: Column, identity: Identity): Promise<boolean> {
    return this.#apply(
      labels.attributes(table.name, column.name),
      [{ op: "column.update", id: column.id, set: { identity } }],
      table.id,
    );
  }

  async setUnsigned(table: Table, column: Column, isOn: boolean): Promise<void> {
    await this.#apply(
      labels.attributes(table.name, column.name),
      [{ op: "column.update", id: column.id, set: { unsigned: isOn } }],
      table.id,
    );
  }

  /** An enum or set column's values, as one undo step (CO-09.3, CO-10.1). */
  async setValues(table: Table, column: Column, values: string[]): Promise<void> {
    if (!("name" in column.type)) {
      return;
    }
    if (JSON.stringify(values) === JSON.stringify(column.type.values ?? [])) {
      return;
    }
    await this.#apply(
      labels.values(table.name, column.name),
      [{ op: "column.update", id: column.id, set: { type: { ...column.type, values } } }],
      table.id,
    );
  }

  /**
   * A named enum's values, shared by every column using it, as one undo step (CO-09.5). A value
   * kept keeps its comment.
   */
  async setEnumValues(table: Table, enumId: Id, values: string[]): Promise<void> {
    const { namedEnums } = this.#dependencies;
    const namedEnum = namedEnums.get(enumId);
    const oldValues = namedEnum?.values.map((value) => value.name);
    if (!namedEnum || JSON.stringify(values) === JSON.stringify(oldValues)) {
      return;
    }
    const commentOf = (value: string) =>
      namedEnum.values.find((candidate) => candidate.name === value)?.comment;
    const isChanged = await this.#apply(
      labels.enumValues(namedEnum.name),
      [
        {
          op: "enum.update",
          id: enumId,
          set: { values: values.map((value) => enumValue(value, commentOf(value))) },
        },
      ],
      table.id,
    );
    if (isChanged) {
      await namedEnums.whenLoaded();
    }
  }

  /**
   * Renames a named enum; the columns using it show the new name (CO-09.5). Returns false when
   * another enum has the name (ignoring case); an empty or unchanged name keeps the old one.
   */
  renameEnum(table: Table, enumId: Id, enumName: string): boolean {
    const { namedEnums } = this.#dependencies;
    const namedEnum = namedEnums.get(enumId);
    const wanted = enumName.trim();
    if (!namedEnum || wanted === "" || wanted === namedEnum.name) {
      return true;
    }
    const holder = namedEnums.named(wanted);
    if (holder && holder.id !== enumId) {
      return false;
    }
    if (!this.isEditable) {
      return true;
    }
    namedEnums.showRenamed(enumId, wanted);
    void this.#apply(
      labels.enumRenamed(namedEnum.name, wanted),
      [{ op: "enum.update", id: enumId, set: { name: wanted } }],
      table.id,
    ).then((isRenamed) => {
      if (!isRenamed) {
        void namedEnums.load();
      }
    });
    return true;
  }

  /** Adds, changes or (when empty) removes the comment (CO-12). */
  async setComment(table: Table, column: Column, comment: string): Promise<void> {
    const wanted = comment.trim();
    if (wanted === column.comment) {
      return;
    }
    const action = wanted === "" ? "removed from" : column.comment ? "changed on" : "added to";
    await this.#apply(
      labels.comment(action, `${table.name}.${column.name}`),
      [{ op: "column.update", id: column.id, set: { comment: wanted } }],
      table.id,
    );
  }

  /** Moves a column to a new place as one undo step and announces it (CO-13). */
  async moveColumn(table: Table, column: Column, toPosition: number): Promise<boolean> {
    const fromPosition = table.columns.findIndex((candidate) => candidate.id === column.id);
    const target = Math.max(0, Math.min(table.columns.length - 1, toPosition));
    if (fromPosition === -1 || target === fromPosition) {
      return false;
    }
    const isMoved = await this.#apply(
      messages.columnMovedTo(column.name, table.name, target + 1, table.columns.length),
      [{ op: "column.move", id: column.id, index: target }],
      table.id,
    );
    if (isMoved) {
      this.#dependencies.session.announcer.say(
        messages.columnMovedTo(column.name, table.name, target + 1, table.columns.length),
      );
    }
    return isMoved;
  }

  /** Deletes a column with its relationships and index parts, as one undo step (CO-14.1). */
  async deleteColumn(table: Table, column: Column): Promise<void> {
    const isDeleted = await this.#apply(
      labels.delete(table.name, column.name),
      [{ op: "column.delete", id: column.id }],
      table.id,
    );
    if (isDeleted) {
      this.#dependencies.selection.forget([column.id]);
      this.#dependencies.session.announcer.say(
        messages.columnEditing.deleted(column.name, table.name),
      );
    }
  }
}

export function provideColumnActions(actions: ColumnActions): ColumnActions {
  return setContext(contextKey, actions);
}

export function useColumnActions(): ColumnActions {
  return getContext<ColumnActions>(contextKey);
}
