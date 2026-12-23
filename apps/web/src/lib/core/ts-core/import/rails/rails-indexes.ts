// Indexes of a Rails `schema.rb` (IM-10.5), whichever call makes them: `t.index`, `add_index`,
// `t.unique_constraint` and the `index:` of a column or a reference. What a diagram has no place for
// (a condition, an operator class) is left out with a line in the import log (IM-10.6). What Rails
// does with each option is in `abstract/schema_statements.rb` (`add_index_options`, 8.1).
import { dialectNames } from "../convert-import";
import type { ImportedTable, WrittenIndexPart } from "../sql/sql-schema-builder";
import { readIndexParts } from "../sql/table-constraint";
import type { RailsContext } from "./rails-columns";
import { nameOf, namesOf, RailsOptions, valueIn } from "./rails-options";
import { readSqlText } from "./rails-sql";
import type { TableReader } from "./rails-tables";
import type { RubyPair, RubyValue } from "./ruby-calls";

/** The longest index name Rails writes, in bytes; a longer one gets a hash (`max_index_name_size`). */
const longestIndexName = 62;

export type WrittenRailsIndex = {
  /** The names of the columns, or one expression as SQL. */
  columns: readonly string[] | string;
  /** The name without a `name:`; null when Rails makes one with a hash. */
  name: string | null;
  options: readonly RubyPair[];
  line: number;
};

/** The name Rails gives an index without one; null when it would be a hash (`generate_index_name`). */
export function generatedIndexName(
  { table }: ImportedTable,
  columns: readonly string[] | string,
): string | null {
  const names =
    typeof columns === "string" ? (columns.match(/\w+/g) ?? []).join("_") : columns.join("_and_");
  const name = `index_${table.name}_on_${names}`;
  return new TextEncoder().encode(name).length <= longestIndexName ? name : null;
}

/**
 * What `read` makes of an option with one value for every column or a value by column
 * (`options_for_index_columns`); null for a column without one. A value that cannot be read, or one
 * for a column the index does not have, is one line in the log.
 */
function readByColumn<Read>(
  options: RailsOptions,
  key: string,
  columnNames: readonly string[],
  read: (value: RubyValue) => Read | null,
): (Read | null)[] {
  const written = options.valueOf(key);
  const pairs = written?.kind === "pairs" ? written.pairs : null;
  let isUnderstood = pairs?.every((pair) => columnNames.includes(pair.key)) ?? true;
  const found = columnNames.map((columnName) => {
    const value = pairs ? valueIn(pairs, columnName) : written;
    if (!value || value.kind === "nil") {
      return null;
    }
    const readValue = read(value);
    isUnderstood &&= readValue !== null;
    return readValue;
  });
  if (!isUnderstood) {
    options.warnNotUnderstood(key);
  }
  return found;
}

/** `:desc` or `"DESC NULLS LAST"`; null when it is no order. */
function orderOf(value: RubyValue): { order: "asc" | "desc"; nulls: string } | null {
  const words = nameOf(value)
    ?.toUpperCase()
    .split(/[ \t\r\n]+/)
    .filter((word) => word !== "");
  if (!words) {
    return null;
  }
  const order = words[0] === "DESC" ? "desc" : "asc";
  const nulls = words.slice(words[0] === "DESC" || words[0] === "ASC" ? 1 : 0).join(" ");
  return ["", "NULLS FIRST", "NULLS LAST"].includes(nulls) ? { order, nulls } : null;
}

function lengthOf(value: RubyValue): number | null {
  const digits = value.kind === "number" ? value.value.replaceAll("_", "") : "";
  return /^[1-9]\d*$/.test(digits) ? Number(digits) : null;
}

/** The columns with their `order:` and, in MySQL, their `length:`. */
function columnParts(
  options: RailsOptions,
  columnNames: readonly string[],
  { dialect }: RailsContext,
): WrittenIndexPart[] {
  const orders = readByColumn(options, "order", columnNames, orderOf);
  for (const [index, read] of orders.entries()) {
    if (read?.nulls) {
      options.warn(`${read.nulls} of ${columnNames[index]} is not kept`);
    }
  }
  const lengths = readByColumn(options, "length", columnNames, lengthOf);
  const hasLengths = dialect === "mysql" || dialect === "mariadb";
  if (!hasLengths && lengths.some((length) => length !== null)) {
    options.warn(`length is not kept, as ${dialectNames[dialect]} indexes whole values`);
  }
  return columnNames.map((columnName, index) => {
    const length = hasLengths ? lengths[index]! : null;
    return {
      columnName,
      order: orders[index]?.order ?? "asc",
      ...(length === null ? {} : { length }),
    };
  });
}

/** `type: :fulltext`, which is MySQL's; its adapter has these two. */
function mysqlIndexType(options: RailsOptions, { dialect }: RailsContext): string | null {
  const written = options.nameOf("type")?.toLowerCase() ?? null;
  const hasTypes = dialect === "mysql" || dialect === "mariadb";
  if (written === null || (hasTypes && ["fulltext", "spatial"].includes(written))) {
    return written;
  }
  options.warnNotUnderstood("type");
  return null;
}

/** Adds the index; false when its expression is no SQL. */
export function addRailsIndex(
  context: RailsContext,
  imported: ImportedTable,
  { columns, name: givenName, options: pairs, line }: WrittenRailsIndex,
): boolean {
  const { builder } = context;
  const tableName = imported.table.name;
  const options = new RailsOptions(pairs, `Index on ${tableName}`, line, builder);
  const parts =
    typeof columns === "string"
      ? readSqlText(columns, builder.flavor, (reader) => readIndexParts(reader, reader.rest()))
      : columnParts(options, columns, context);
  if (!parts) {
    return false;
  }
  const name = options.nameOf("name") ?? givenName;
  let isUnique = options.booleanOf("unique") === true;
  const where = options.valueOf("where");
  if (where && where.kind !== "nil") {
    // The words of the SQL import, and its choice: a unique key would refuse rows the database takes.
    const named = `Index ${name ?? `on ${tableName}`}`;
    const condition = nameOf(where) ?? "its condition holds";
    builder.warn(
      line,
      isUnique
        ? `${named} is unique only for rows where ${condition}; it was imported as a plain index`
        : `${named} only covers rows where ${condition}; it was imported for every row`,
    );
    isUnique = false;
  }
  options.warnAboutNotKept(["opclass", "include", "nulls_not_distinct"]);
  if (options.booleanOf("enabled") === false) {
    options.warn("it is disabled, which is not kept");
  }
  const method = options.nameOf("using")?.toLowerCase() ?? null;
  builder.addIndexAsWritten(
    imported,
    {
      name,
      kind: isUnique ? "unique" : "index",
      method: mysqlIndexType(options, context) ?? method,
      parts,
      comment: options.nameOf("comment") ?? "",
    },
    line,
  );
  options.warnAboutRest(["if_exists", "if_not_exists", "algorithm", "deferrable"]);
  return true;
}

/** `t.index ["a", "b"]`, or a text that is an expression (`expression_column_name?`). */
export const readIndex: TableReader = (context, imported, call) => {
  const [written] = call.arguments;
  const columns =
    written?.kind === "text" && /\W/.test(written.value) ? written.value : namesOf(written);
  if (columns === null || call.arguments.length !== 1) {
    return false;
  }
  const name = generatedIndexName(imported, columns);
  const { options, line } = call;
  return addRailsIndex(context, imported, { columns, name, options, line });
};

/** `t.unique_constraint ["a", "b"]`; without a `name:` Rails names it by a hash. */
export const readUniqueConstraint: TableReader = (context, imported, call) => {
  const columns = namesOf(call.arguments[0]);
  if (columns === null || call.arguments.length !== 1) {
    return false;
  }
  const isUnique: RubyPair = { key: "unique", value: { kind: "boolean", value: true } };
  const options = [...call.options, isUnique];
  return addRailsIndex(context, imported, { columns, name: null, options, line: call.line });
};
