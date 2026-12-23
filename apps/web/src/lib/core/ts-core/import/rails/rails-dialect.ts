// The dialect a Rails `schema.rb` is read as (IM-10.7). Rails writes the same calls for every
// database, so only what one adapter alone writes shows which one made the file.
import type { Dialect } from "@dbtablesketch/core-protocol";

import { nameOf, valueIn } from "./rails-options";
import { isPostgresqlType } from "./rails-types";
import type { RubyCall } from "./ruby-calls";

const postgresqlCalls = ["enable_extension", "create_enum"];
/** Words of MySQL's table options, which Rails keeps in `options:` (`mysql/schema_dumper.rb`). */
const mysqlTableOptions = ["ENGINE=", "CHARSET=", "ROW_FORMAT="];

/** The names a call has where a type can stand. */
function typeNamesOf(call: RubyCall): (string | null)[] {
  const id = valueIn(call.options, "id");
  const takesType = call.name === "column" || call.name === "primary_key";
  return [
    call.name,
    takesType ? nameOf(call.arguments[1]) : null,
    nameOf(valueIn(call.options, "type")),
    nameOf(id?.kind === "pairs" ? valueIn(id.pairs, "type") : id),
  ];
}

/** Whether a column or key has a type of PostgreSQL alone, or is an array, which only it has. */
function hasPostgresqlType(call: RubyCall): boolean {
  const array = valueIn(call.options, "array");
  return (
    (array?.kind === "boolean" && array.value) ||
    typeNamesOf(call).some((typeName) => typeName !== null && isPostgresqlType(typeName))
  );
}

function hasMysqlOptions({ options }: RubyCall): boolean {
  const written = nameOf(valueIn(options, "options"))?.toUpperCase().replaceAll(" ", "") ?? "";
  return (
    nameOf(valueIn(options, "charset")) !== null ||
    mysqlTableOptions.some((word) => written.includes(word))
  );
}

/** The chosen dialect, or the one the calls show, or the diagram's, or PostgreSQL. */
export function railsDialectOf(
  calls: readonly RubyCall[],
  chosen: Dialect | null,
  diagramDialect: Dialect | null,
): Dialect {
  if (chosen) {
    return chosen;
  }
  const tables = calls.filter((call) => call.name === "create_table");
  if (
    calls.some((call) => postgresqlCalls.includes(call.name)) ||
    tables.some((table) => [table, ...(table.block?.calls ?? [])].some(hasPostgresqlType))
  ) {
    return "postgresql";
  }
  if (tables.some(hasMysqlOptions)) {
    return diagramDialect === "mariadb" ? "mariadb" : "mysql";
  }
  return diagramDialect ?? "postgresql";
}
