// A diagram with what MariaDB takes only in its own form (DB-11.2): a `uuid()` default, column
// checks beside a comment, with a name and in pairs, and an index on an expression.
import type { Check, Column, Diagram } from "@dbtablesketch/core-protocol";
import { blogDiagram } from "@dbtablesketch/core-protocol/conformance";

function columnOf(name: string, typeName: string, settings: Partial<Column> = {}): Column {
  return {
    id: `c-${name}`,
    name,
    type: { name: typeName, params: [], array_dims: 0 },
    nullable: false,
    primary_key: false,
    unique: false,
    auto_increment: false,
    identity: null,
    unsigned: false,
    default: null,
    checks: [],
    comment: "",
    ...settings,
  };
}

function checkOf(id: string, name: string | null, expression: string): Check {
  return { id, name, expression };
}

export function mariadbHardCases(dialect: "mariadb" | "mysql" = "mariadb"): Diagram {
  const diagram = blogDiagram();
  return {
    ...diagram,
    name: "Hard cases",
    dialect,
    schema: {
      ...diagram.schema,
      relationships: [],
      tables: [
        {
          id: "t-visits",
          schema_id: null,
          name: "visits",
          alias: null,
          comment: "",
          color: null,
          group_id: null,
          columns: [
            columnOf("id", "uuid", {
              primary_key: true,
              default: { kind: "expression", value: "uuid()" },
            }),
            columnOf("address", "inet6"),
            columnOf("rating", "int", {
              comment: "One to five",
              checks: [checkOf("k-rating", null, "rating between 1 and 5")],
            }),
            columnOf("pages", "int", {
              comment: "Pages seen",
              checks: [checkOf("k-pages", "pages_positive", "pages > 0")],
            }),
            columnOf("seconds", "int", {
              checks: [
                checkOf("k-seconds-low", null, "seconds >= 0"),
                checkOf("k-seconds-high", "seconds_in_a_day", "seconds < 86400"),
              ],
            }),
            columnOf("label", "varchar", {
              type: { name: "varchar", params: [40], array_dims: 0 },
              default: { kind: "expression", value: "concat('a', 'b')" },
            }),
          ],
          indexes: [
            {
              id: "i-label-lower",
              name: "visits_label\nlower",
              kind: "index",
              method: null,
              parts: [{ expression: "lower(label)", order: "asc" }],
              comment: "",
            },
            {
              id: "i-address",
              name: null,
              kind: "index",
              method: null,
              parts: [{ column_id: "c-address", order: "asc" }],
              comment: "",
            },
          ],
          checks: [checkOf("k-visits", null, "pages <= seconds")],
          records: {
            columns: ["c-address", "c-rating", "c-pages", "c-seconds"],
            rows: [["::1", 5, 2, 60]],
          },
        },
      ],
    },
    layout: {
      ...diagram.layout,
      tables: { "t-visits": { x: 0, y: 0, width: 240, collapsed: false, locked: false } },
    },
  };
}
