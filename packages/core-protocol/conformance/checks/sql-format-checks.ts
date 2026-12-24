// The SQL formatter (TL-01, 09-core-interface.md, Tools). What each option and dialect gives is in
// fixtures/sql-format/; here only what the request promises around it.
import { expect } from "../conformance-session";
import type { ConformanceCheck } from "./conformance-check";

export const sqlFormatChecks: ConformanceCheck[] = [
  {
    name: "sql.format lays SQL out without an open document, with the options and their defaults",
    requires: ["sql.format"],
    covers: { requests: ["sql.format"], errors: ["invalid_request", "parse_error"] },
    async run(session) {
      const text = "select a from t where b=1 and c=2;";
      const standard = await session.call("sql.format", { text, dialect: "postgresql" });
      expect(
        standard.text === "select\n  a\nfrom\n  t\nwhere\n  b = 1\n  and c = 2;\n",
        `the SQL is formatted as ${JSON.stringify(standard.text)}`,
      );
      const upper = await session.call("sql.format", {
        text,
        dialect: "postgresql",
        options: { keyword_case: "upper", style: "tabular" },
      });
      expect(
        upper.text === "SELECT    a\nFROM      t\nWHERE     b = 1\nAND       c = 2;\n",
        `the options give ${JSON.stringify(upper.text)}`,
      );
      await session.refuse(
        "sql.format",
        { text, dialect: "postgresql", options: { indent: "3" } } as never,
        "invalid_request",
      );
      await session.refuse("sql.format", { text: "select 'a", dialect: "mysql" }, "parse_error");
    },
  },
];
