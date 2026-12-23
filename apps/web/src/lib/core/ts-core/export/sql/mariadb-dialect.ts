// MariaDB SQL (DB-11.2): MySQL's, but for the UUID defaults, which MariaDB writes without
// parentheses, and for the column checks and expression indexes it refuses (MariaDB 12.3).
import type { Default } from "@dbtablesketch/core-protocol";

import { mysqlDialect } from "./mysql-dialect";
import { hasExpressionPart, type SqlDialect } from "./sql-dialect";

/** The UUID functions, written as they are in a default. */
const uuidDefaultExpression = /^(uuid|uuid_v4|uuid_v7)\(\)$/i;

export const mariadbDialect: SqlDialect = {
  ...mysqlDialect,
  dialects: ["mariadb"],
  defaultValue(value: Default) {
    return value.kind === "expression" && uuidDefaultExpression.test(value.value)
      ? value.value
      : mysqlDialect.defaultValue(value);
  },
  takesOneUnnamedColumnCheck: true,
  refusedIndexReason: (index) =>
    hasExpressionPart(index) ? "is on an expression, which MariaDB does not index" : null,
};
