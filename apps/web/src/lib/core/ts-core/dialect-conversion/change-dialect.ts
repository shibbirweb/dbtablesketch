// `dialect.change` (DB-14.1, DB-14.2): switches the diagram's dialect and converts what the
// other dialect writes differently, as the design preview's switch does (`setDialect`): every
// column type becomes the nearest type in the registry (unknown types are kept), known default
// functions are rewritten, and enums move between named enums and values on the column. Returns
// every column whose type had no exact match.
import type {
  Column,
  ColumnType,
  ColumnWithoutExactMatch,
  Default,
  Dialect,
  DialectChangeReport,
  Enum,
  Id,
  Table,
} from "@dbtablesketch/core-protocol";

import { CoreFailure } from "../core-failure";
import type { OperationContext } from "../operations/operation-context";
import { findCatalogType } from "../type-catalog";
import {
  type DialectConversion,
  dialectsWithNamedEnums,
  findDialectConversion,
} from "./dialect-conversions";

type ConvertedType = { type: ColumnType; isExact: boolean };

const sameParams = (first: (number | string)[], second: (number | string)[]) =>
  first.length === second.length &&
  first.every((param, position) => String(param) === String(second[position]));

/**
 * The nearest type for a named type in the dialect switched to. Parameters are kept unless the
 * entry gives its own (`timestamp(6)` becomes `datetime(6)`); an integer type that takes none
 * drops them, since MySQL's display width means nothing elsewhere (`int(11)` is `integer`).
 * A kept type is exact when the dialect knows it; array brackets need a type that takes them.
 */
export function convertNamedType(
  type: Extract<ColumnType, { name: string }>,
  conversion: DialectConversion,
): ConvertedType {
  const typeName = type.name.trim().toLowerCase().replace(/\s+/g, " ");
  const mapping = conversion.types.find(
    (candidate) =>
      candidate.from === typeName &&
      (!candidate.fromParams || sameParams(candidate.fromParams, type.params)),
  );
  const name = mapping?.to ?? type.name;
  const catalogType = findCatalogType(conversion.to, name);
  const isWidthOnly = catalogType?.family === "integer" && catalogType.params.length === 0;
  const params = isWidthOnly ? [] : (mapping?.toParams ?? type.params);
  const holdsArrays = type.array_dims === 0 || catalogType?.supports.includes("array") === true;
  const isExact = (mapping?.isExact ?? catalogType !== undefined) && holdsArrays;
  return {
    type: {
      name,
      params: [...params],
      array_dims: type.array_dims,
      ...(type.values ? { values: [...type.values] } : {}),
    },
    isExact,
  };
}

/** A default function written the other dialect's way (`now()`, `CURRENT_TIMESTAMP`). */
export function convertDefault(
  value: Default | null,
  conversion: DialectConversion,
): Default | null {
  if (value?.kind !== "expression") {
    return value;
  }
  const rewritten = conversion.defaultFunctions[value.value.trim().toLowerCase()];
  return rewritten === undefined ? value : { kind: "expression", value: rewritten };
}

/** A type as people read it, for the report: `char(36)`, `decimal(19,2)`, `text[]`, an enum's name. */
function typeTextOf(type: ColumnType, enumNames: ReadonlyMap<Id, string>): string {
  const arraySuffix = "[]".repeat(type.array_dims);
  if ("enum_id" in type) {
    return `${enumNames.get(type.enum_id) ?? "enum"}${arraySuffix}`;
  }
  const params = type.params.length > 0 ? `(${type.params.join(",")})` : "";
  return `${type.name}${params}${arraySuffix}`;
}

class DialectChange {
  private readonly enumNames = new Map<Id, string>();
  private readonly enumsById = new Map<Id, Enum>();
  readonly columnsWithoutExactMatch: ColumnWithoutExactMatch[] = [];

  constructor(
    private readonly context: OperationContext,
    private readonly conversion: DialectConversion,
  ) {
    for (const namedEnum of context.document.schema.enums) {
      this.enumNames.set(namedEnum.id, namedEnum.name);
      this.enumsById.set(namedEnum.id, namedEnum);
    }
  }

  private get toNamedEnums(): boolean {
    return dialectsWithNamedEnums.includes(this.conversion.to);
  }

  private get fromNamedEnums(): boolean {
    return dialectsWithNamedEnums.includes(this.conversion.from);
  }

  /** `<table>_<column>`, numbered from `_2` while the name is taken, ignoring case (CO-09.5). */
  private uniqueEnumName(baseName: string): string {
    const takenNames = new Set(
      this.context.document.schema.enums.map((namedEnum) => namedEnum.name.toLowerCase()),
    );
    let name = baseName;
    for (let number = 2; takenNames.has(name.toLowerCase()); number += 1) {
      name = `${baseName}_${number}`;
    }
    return name;
  }

  /** A column's own values become a named enum of its own; `set` has no exact match. */
  private namedEnumFor(table: Table, column: Column, values: string[]): ColumnType {
    const { document, recorder, change, newId } = this.context;
    const namedEnum: Enum = {
      id: newId(),
      schema_id: table.schema_id,
      name: this.uniqueEnumName(`${table.name}_${column.name}`),
      values: values.map((value) => ({ name: value, comment: "" })),
      comment: "",
    };
    recorder.insertAt(document.schema.enums, document.schema.enums.length, namedEnum);
    this.enumNames.set(namedEnum.id, namedEnum.name);
    change.touch(namedEnum.id);
    return { enum_id: namedEnum.id, array_dims: column.type.array_dims };
  }

  private convertType(table: Table, column: Column): ConvertedType {
    const type = column.type;
    if ("enum_id" in type) {
      if (this.toNamedEnums) {
        return { type: structuredClone(type), isExact: true };
      }
      // The named enum's values are copied into the column, as MySQL writes them.
      const values = this.enumsById.get(type.enum_id)?.values.map((value) => value.name) ?? [];
      return convertNamedType(
        { name: "enum", params: [], array_dims: type.array_dims, values },
        this.conversion,
      );
    }
    if (type.values !== undefined && this.toNamedEnums && !this.fromNamedEnums) {
      const isEnum = type.name.trim().toLowerCase() === "enum";
      return { type: this.namedEnumFor(table, column, type.values), isExact: isEnum };
    }
    return convertNamedType(type, this.conversion);
  }

  convertColumn(table: Table, column: Column): void {
    const { recorder, change } = this.context;
    const oldTypeText = typeTextOf(column.type, this.enumNames);
    const converted = this.convertType(table, column);
    const newDefault = convertDefault(column.default, this.conversion);
    if (JSON.stringify(converted.type) !== JSON.stringify(column.type)) {
      recorder.setField(column, "type", converted.type);
      change.touch(column.id, table.id);
    }
    if (newDefault !== column.default) {
      recorder.setField(column, "default", newDefault);
      change.touch(column.id, table.id);
    }
    if (!converted.isExact) {
      this.columnsWithoutExactMatch.push({
        table_id: table.id,
        column_id: column.id,
        table_name: table.name,
        column_name: column.name,
        old_type: oldTypeText,
        new_type: typeTextOf(converted.type, this.enumNames),
      });
    }
  }

  /** The diagram's default column type (CO-18.2) follows, so new columns fit the dialect. */
  convertDefaultColumnType(): void {
    const { document, recorder } = this.context;
    const type = document.settings.default_column_type;
    if ("enum_id" in type) {
      return;
    }
    const converted = convertNamedType(type, this.conversion).type;
    if (JSON.stringify(converted) !== JSON.stringify(type)) {
      recorder.setField(document.settings, "default_column_type", converted);
    }
  }

  /** Named enums go when the dialect has none: every column using one now holds its values. */
  removeNamedEnums(): void {
    const { document, recorder, change } = this.context;
    if (this.toNamedEnums) {
      return;
    }
    for (let position = document.schema.enums.length - 1; position >= 0; position -= 1) {
      const removed = recorder.removeAt(document.schema.enums, position);
      change.touch(removed.id);
    }
  }
}

export function changeDialect(context: OperationContext, dialect: Dialect): DialectChangeReport {
  const { document, recorder, change } = context;
  const from = document.dialect;
  if (from === dialect) {
    return { from, to: dialect, columns_without_exact_match: [] };
  }
  const conversion = findDialectConversion(from, dialect);
  if (!conversion) {
    throw new CoreFailure(
      "unsupported",
      `This core cannot convert a diagram from ${from} to ${dialect} yet`,
      { from, to: dialect },
    );
  }
  const dialectChange = new DialectChange(context, conversion);
  for (const table of document.schema.tables) {
    for (const column of table.columns) {
      dialectChange.convertColumn(table, column);
    }
  }
  dialectChange.convertDefaultColumnType();
  dialectChange.removeNamedEnums();
  recorder.setField(document, "dialect", dialect);
  change.touch(document.id);
  change.markSchemaChanged();
  return {
    from,
    to: dialect,
    columns_without_exact_match: dialectChange.columnsWithoutExactMatch,
  };
}
