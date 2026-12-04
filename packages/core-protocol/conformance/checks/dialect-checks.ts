// Changing the diagram's dialect (DB-14.1, DB-14.2; 09-core-interface.md, Operations):
// `dialect.change` maps types to the other dialect's nearest ones, rewrites known default
// functions, moves enums between named enums and column values, reports every column without an
// exact match and is one undo step.
import type { Diagram } from "../../src/index";
import { expect } from "../conformance-session";
import { blogDiagram, encodeDocument, sameJson, withoutMeta } from "../documents";
import type { ConformanceCheck } from "./conformance-check";

/** The blog with users.email a uuid, a created_at of now() and a status from a named enum. */
function blogWithPostgresqlTypes(): Diagram {
  const diagram = blogDiagram();
  const users = diagram.schema.tables[0]!;
  const email = users.columns[1]!;
  email.type = { name: "uuid", params: [], array_dims: 0 };
  users.columns.push(
    {
      ...structuredClone(email),
      id: "c-users-created",
      name: "created_at",
      type: { name: "timestamptz", params: [], array_dims: 0 },
      unique: false,
      default: { kind: "expression", value: "now()" },
    },
    {
      ...structuredClone(email),
      id: "c-users-status",
      name: "status",
      type: { enum_id: "e-status", array_dims: 0 },
      unique: false,
    },
  );
  diagram.schema.enums = [
    {
      id: "e-status",
      schema_id: null,
      name: "user_status",
      values: [
        { name: "active", comment: "" },
        { name: "banned", comment: "" },
      ],
      comment: "",
    },
  ];
  return diagram;
}

const columnOf = (document: Diagram, columnId: string) =>
  document.schema.tables
    .flatMap((table) => table.columns)
    .find((column) => column.id === columnId)!;

export const dialectChecks: ConformanceCheck[] = [
  {
    name: "DB-14.2 dialect.change converts types, defaults and enums both ways, reports columns without an exact match and is one undo step",
    requires: [
      "open",
      "open:dbtablesketch",
      "serialize",
      "serialize:dbtablesketch",
      "apply",
      "undo",
      "redo",
      "op:dialect.change",
    ],
    covers: { requests: ["apply", "undo", "redo"], operations: ["dialect.change"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogWithPostgresqlTypes()) });
      const before = await session.document();
      const toMysql = await session.call("apply", {
        label: "Change dialect",
        merge_key: null,
        ops: [{ op: "dialect.change", dialect: "mysql" }],
      });
      const mysql = await session.document();
      expect(mysql.dialect === "mysql", `the dialect is ${mysql.dialect}`);
      expect(
        sameJson(columnOf(mysql, "c-users-email").type, {
          name: "char",
          params: [36],
          array_dims: 0,
        }),
        "uuid is not char(36)",
      );
      expect(
        sameJson(columnOf(mysql, "c-users-created").default, {
          kind: "expression",
          value: "CURRENT_TIMESTAMP",
        }),
        "now() is not CURRENT_TIMESTAMP",
      );
      expect(
        sameJson(columnOf(mysql, "c-users-status").type, {
          name: "enum",
          params: [],
          array_dims: 0,
          values: ["active", "banned"],
        }) && mysql.schema.enums.length === 0,
        "the named enum's values are not on the column",
      );
      const report = toMysql.dialect_change;
      expect(
        report?.from === "postgresql" &&
          report.to === "mysql" &&
          sameJson(
            report.columns_without_exact_match.map((column) => [
              column.column_id,
              column.old_type,
              column.new_type,
            ]),
            [
              ["c-users-email", "uuid", "char(36)"],
              ["c-users-created", "timestamptz", "datetime"],
            ],
          ),
        `the report is ${JSON.stringify(report)}`,
      );

      await session.call("undo", {});
      expect(
        sameJson(withoutMeta(await session.document()), withoutMeta(before)),
        "undo did not restore the diagram exactly",
      );
      await session.call("redo", {});
      expect(
        sameJson(withoutMeta(await session.document()), withoutMeta(mysql)),
        "redo did not give the same diagram as the change",
      );

      await session.call("apply", {
        label: "Change dialect",
        merge_key: null,
        ops: [{ op: "dialect.change", dialect: "postgresql" }],
      });
      const postgresql = await session.document();
      const [namedEnum] = postgresql.schema.enums;
      expect(
        postgresql.dialect === "postgresql" &&
          postgresql.schema.enums.length === 1 &&
          namedEnum?.name === "users_status" &&
          sameJson(
            namedEnum.values.map((value) => value.name),
            ["active", "banned"],
          ) &&
          sameJson(columnOf(postgresql, "c-users-status").type, {
            enum_id: namedEnum.id,
            array_dims: 0,
          }),
        "the column's values did not become a named enum of its own",
      );
      expect(
        sameJson(columnOf(postgresql, "c-users-created").default, {
          kind: "expression",
          value: "now()",
        }),
        "CURRENT_TIMESTAMP is not now()",
      );
    },
  },
];
