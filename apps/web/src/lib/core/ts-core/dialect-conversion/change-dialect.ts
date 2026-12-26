// `dialect.change` (DB-14.1, DB-14.2): switches the diagram's dialect and converts what the
// other dialect writes differently, as the design preview's switch does (`setDialect`): every
// column type becomes the nearest type in the registry (unknown types are kept), known default
// functions are rewritten, and enums move between named enums, values on the column and a check of
// the values, where a default's cast to the enum goes too. A column also loses `unsigned` and auto
// increment where the dialect has no place for them (DB-10.8), and an identity column becomes an auto
// increment one or the other way (CO-07.6). Returns every column whose type had
// no exact match, that lost one of these or whose default still casts to its enum.
import type {
  Check,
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

import { columnTypeText } from "../column-type-text";
import { CoreFailure } from "../core-failure";
import {
  canBeIdentity,
  defaultIdentity,
  hasIdentityColumns,
  identityFields,
} from "../identity-columns";
import { defaultWithoutEnum, enumTypeName } from "../operations/enum-casts";
import type { OperationContext } from "../operations/operation-context";
import { findCatalogType, takesAnyTypeName } from "../type-catalog";
import { sqliteAffinity } from "../type-catalog/sqlite-affinity";
import {
  type DialectConversion,
  dialectsWithNamedEnums,
  findDialectConversion,
} from "./dialect-conversions";
import { valuesCheckExpression } from "./values-check";

type ConvertedType = { type: ColumnType; isExact: boolean };

const sameParams = (first: (number | string)[], second: (number | string)[]) =>
  first.length === second.length &&
  first.every(
    (param, position) => String(param).toLowerCase() === String(second[position]).toLowerCase(),
  );

/** The type with its first parameter brought under the dialect's limit for it (`max`, 38 digits). */
function withinLimit(
  { name, params, isExact }: { name: string; params: (number | string)[]; isExact: boolean },
  typeLimits: DialectConversion["typeLimits"],
) {
  const limit = typeLimits?.[name];
  const [first, ...others] = params;
  if (!limit || !(Number(first) > limit.largest)) {
    return { name, params, isExact };
  }
  const { firstParam } = limit;
  const limitedParams =
    firstParam === undefined
      ? params
      : firstParam === "max"
        ? [firstParam]
        : [firstParam, ...others.map((param) => (Number(param) > firstParam ? firstParam : param))];
  return { name: limit.to, params: limitedParams, isExact: isExact && limit.isExact };
}

/**
 * The nearest type for a named type in the dialect switched to. Parameters are kept unless the
 * entry gives its own (`timestamp(6)` becomes `datetime(6)`); an integer type that takes none
 * drops them, since MySQL's display width means nothing elsewhere (`int(11)` is `integer`),
 * unless both dialects write it (`tinyint(1)` in MySQL and MariaDB).
 * A kept type is exact when the dialect knows it; array brackets need a type that takes them.
 * Where values become checks (SQLite, SQL Server), the conversion says which type an array and an
 * enum get, and no type holds values. A parameter over the new type's limit is brought under it.
 */
export function convertNamedType(
  type: Extract<ColumnType, { name: string }>,
  conversion: DialectConversion,
): ConvertedType {
  const typeName = type.name.trim().toLowerCase().replace(/\s+/g, " ");
  const { valuesBecomeChecks } = conversion;
  if (valuesBecomeChecks && (type.array_dims > 0 || typeName === "enum")) {
    const { name, params } =
      type.array_dims > 0 ? valuesBecomeChecks.arrays : valuesBecomeChecks.values;
    return { type: { name, params: [...params], array_dims: 0 }, isExact: false };
  }
  const mapping = conversion.types.find(
    (candidate) =>
      candidate.from === typeName &&
      (!candidate.fromParams || sameParams(candidate.fromParams, type.params)),
  );
  const name = mapping?.to ?? type.name;
  const catalogType = findCatalogType(conversion.to, name);
  const isWidthOnly =
    !conversion.keepsDisplayWidths &&
    catalogType?.family === "integer" &&
    catalogType.params.length === 0;
  const params = isWidthOnly ? [] : (mapping?.toParams ?? type.params);
  const holdsArrays = type.array_dims === 0 || catalogType?.supports.includes("array") === true;
  const isKnownName = catalogType !== undefined || takesAnyTypeName(conversion.to);
  const limited = withinLimit(
    { name, params, isExact: (mapping?.isExact ?? isKnownName) && holdsArrays },
    conversion.typeLimits,
  );
  return {
    type: {
      name: limited.name,
      params: [...limited.params],
      array_dims: type.array_dims,
      ...(type.values && !valuesBecomeChecks ? { values: [...type.values] } : {}),
    },
    isExact: limited.isExact,
  };
}

/**
 * A default function written the other dialect's way (`now()`, `CURRENT_TIMESTAMP`), for a column
 * of the new type (SQL Server has another one for a time with an offset).
 */
export function convertDefault(
  value: Default | null,
  newType: ColumnType,
  conversion: DialectConversion,
): Default | null {
  if (value?.kind !== "expression") {
    return value;
  }
  const written = value.value.trim().toLowerCase();
  const functionsOfType =
    "name" in newType ? conversion.defaultFunctionsByType?.[newType.name] : undefined;
  const rewritten = functionsOfType?.[written] ?? conversion.defaultFunctions[written];
  return rewritten === undefined ? value : { kind: "expression", value: rewritten };
}

const hasIntegerAffinity = (type: ColumnType) =>
  "name" in type && sqliteAffinity(type.name) === "integer";

const integerType = (): ColumnType => ({ name: "integer", params: [], array_dims: 0 });

/** Whether the column alone is the table's primary key, by its flag or by the primary index. */
function isWholePrimaryKey(table: Table, column: Column): boolean {
  const flaggedColumns = table.columns.filter((candidate) => candidate.primary_key);
  if (flaggedColumns.length > 0) {
    return flaggedColumns.length === 1 && column.primary_key;
  }
  const parts = table.indexes.find((index) => index.kind === "primary")?.parts ?? [];
  const [firstPart] = parts;
  return (
    parts.length === 1 &&
    firstPart !== undefined &&
    "column_id" in firstPart &&
    firstPart.column_id === column.id
  );
}

/** Whether the dialect counts in a column of this type; a type it does not know is left as it is. */
function canCountByItself(dialect: Dialect, type: ColumnType): boolean {
  return (
    "name" in type &&
    findCatalogType(dialect, type.name)?.supports.includes("auto_increment") !== false
  );
}

function isDefaultIdentity(identity: Column["identity"]): boolean {
  return (
    identity === null ||
    (identity.seed === defaultIdentity.seed && identity.increment === defaultIdentity.increment)
  );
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

  /** The values an enum column chooses one of; none for a `set` or an array of enums. */
  private enumValues(type: ColumnType): string[] {
    if (type.array_dims > 0) {
      return [];
    }
    if ("enum_id" in type) {
      return this.enumsById.get(type.enum_id)?.values.map((value) => value.name) ?? [];
    }
    return type.name.trim().toLowerCase() === "enum" ? (type.values ?? []) : [];
  }

  /** The column's default without the cast to a named enum that becomes values. */
  private defaultWithoutItsEnum(column: Column): ReturnType<typeof defaultWithoutEnum> {
    const namedEnum =
      "enum_id" in column.type && !this.toNamedEnums
        ? this.enumsById.get(column.type.enum_id)
        : undefined;
    return namedEnum
      ? defaultWithoutEnum(
          column.default,
          enumTypeName(namedEnum, this.context.document.schema.schemas),
        )
      : { newDefault: column.default, keepsCast: false };
  }

  /** The values an enum column loses become one more check on it (DB-10.8, DB-15.9). */
  private addValuesCheck(
    table: Table,
    column: Column,
    values: string[],
    wordsNeedingQuotes: ReadonlySet<string>,
  ): void {
    const { recorder, change, newId } = this.context;
    const expression = valuesCheckExpression(column.name, values, wordsNeedingQuotes);
    const check: Check = { id: newId(), name: null, expression };
    recorder.insertAt(column.checks, column.checks.length, check);
    change.touch(check.id, column.id, table.id);
  }

  convertColumn(table: Table, column: Column): void {
    const { recorder, change } = this.context;
    const { countsOnlyIntegerPrimaryKey, dropsUnsigned, valuesBecomeChecks } = this.conversion;
    const oldTypeText = columnTypeText(column.type, this.enumNames);
    const checkedValues = valuesBecomeChecks ? this.enumValues(column.type) : [];
    const converted = this.convertType(table, column);
    const hadIdentities = hasIdentityColumns(this.conversion.from);
    const getsIdentities = hasIdentityColumns(this.conversion.to);
    const counts =
      column.auto_increment || ((hadIdentities || getsIdentities) && column.identity !== null);
    const isCountingKey =
      counts && isWholePrimaryKey(table, column) && hasIntegerAffinity(converted.type);
    const newType = countsOnlyIntegerPrimaryKey && isCountingKey ? integerType() : converted.type;
    const losesUnsigned = dropsUnsigned === true && column.unsigned;
    const canCount = countsOnlyIntegerPrimaryKey
      ? isCountingKey
      : getsIdentities
        ? canBeIdentity(newType)
        : !hadIdentities || canCountByItself(this.conversion.to, newType);
    const stopsCounting = counts && !canCount;
    const counted = getsIdentities
      ? identityFields(column, counts && canCount)
      : {
          auto_increment: counts && canCount,
          identity: hadIdentities ? null : column.identity,
        };
    // The seed and increment only SQL Server has (CO-07.6).
    const lostIdentity =
      hadIdentities && !isDefaultIdentity(column.identity) ? column.identity : null;
    const withoutEnum = this.defaultWithoutItsEnum(column);
    const newDefault = convertDefault(withoutEnum.newDefault, newType, this.conversion);
    if (JSON.stringify(newType) !== JSON.stringify(column.type)) {
      recorder.setField(column, "type", newType);
      change.touch(column.id, table.id);
    }
    if (losesUnsigned) {
      recorder.setField(column, "unsigned", false);
      change.touch(column.id, table.id);
    }
    if (counted.auto_increment !== column.auto_increment) {
      recorder.setField(column, "auto_increment", counted.auto_increment);
      change.touch(column.id, table.id);
    }
    if (counted.identity !== column.identity) {
      recorder.setField(column, "identity", counted.identity);
      change.touch(column.id, table.id);
    }
    if (newDefault !== column.default) {
      recorder.setField(column, "default", newDefault);
      change.touch(column.id, table.id);
    }
    if (valuesBecomeChecks && checkedValues.length > 0) {
      this.addValuesCheck(table, column, checkedValues, valuesBecomeChecks.wordsNeedingQuotes);
    }
    if (
      !converted.isExact ||
      losesUnsigned ||
      stopsCounting ||
      lostIdentity ||
      withoutEnum.keepsCast
    ) {
      const oldCounter = lostIdentity
        ? ` identity(${lostIdentity.seed},${lostIdentity.increment})`
        : stopsCounting
          ? " auto_increment"
          : "";
      const lostAttributes = `${losesUnsigned ? " unsigned" : ""}${oldCounter}`;
      const newCounter = lostIdentity && !stopsCounting ? " auto_increment" : "";
      // A default that still casts to the enum is one the new dialect does not read.
      const keptDefault =
        withoutEnum.keepsCast && newDefault?.kind === "expression"
          ? ` default ${newDefault.value}`
          : "";
      this.columnsWithoutExactMatch.push({
        table_id: table.id,
        column_id: column.id,
        table_name: table.name,
        column_name: column.name,
        old_type: `${oldTypeText}${lostAttributes}${keptDefault}`,
        new_type: `${columnTypeText(newType, this.enumNames)}${newCounter}${keptDefault}`,
      });
    }
  }

  /**
   * The diagram's default column type (CO-18.2) follows, so new columns fit the dialect. Where
   * only an `integer` key counts, a whole number type becomes `integer`, so a new id can count.
   */
  convertDefaultColumnType(): void {
    const { document, recorder } = this.context;
    const type = document.settings.default_column_type;
    if ("enum_id" in type) {
      return;
    }
    const nearestType = convertNamedType(type, this.conversion).type;
    const converted =
      this.conversion.countsOnlyIntegerPrimaryKey && hasIntegerAffinity(nearestType)
        ? integerType()
        : nearestType;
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
  // A table shows its schema in some dialects only (DB-09.7).
  for (const table of document.schema.tables) {
    if (table.schema_id !== null) {
      change.touch(table.id);
    }
  }
  change.markSchemaChanged();
  return {
    from,
    to: dialect,
    columns_without_exact_match: dialectChange.columnsWithoutExactMatch,
  };
}
