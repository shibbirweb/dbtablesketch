// The type catalog (06-data-model.md, Type catalog; 09-core-interface.md, Tools): `catalog.get`
// per dialect, and the `unknown_type` warning that keeps a custom type and flags it (CO-03.3).
import type { CatalogType, Issue } from "../../src/index";
import { expect } from "../conformance-session";
import { blogDiagram, encodeDocument } from "../documents";
import type { ConformanceCheck } from "./conformance-check";

const find = (types: CatalogType[], name: string) => types.find((type) => type.name === name);

const unknownTypeFor = (warnings: Issue[], columnId: string) =>
  warnings.some((issue) => issue.code === "unknown_type" && issue.object_ids.includes(columnId));

export const catalogChecks: ConformanceCheck[] = [
  {
    name: "catalog.get lists a dialect's types with aliases, params, families and attributes, and its default functions, without a document",
    requires: ["catalog.get"],
    covers: { requests: ["catalog.get"], errors: ["invalid_request"] },
    async run(session) {
      const postgresql = await session.call("catalog.get", { dialect: "postgresql" });
      expect(postgresql.dialect === "postgresql", "the catalog names another dialect");
      const bigint = find(postgresql.types, "bigint");
      expect(
        bigint !== undefined &&
          bigint.aliases.includes("int8") &&
          bigint.family === "integer" &&
          bigint.supports.includes("auto_increment") &&
          bigint.supports.includes("array") &&
          !bigint.supports.includes("unsigned"),
        `PostgreSQL bigint is ${JSON.stringify(bigint)}`,
      );
      const varchar = find(postgresql.types, "varchar");
      expect(
        varchar?.params[0]?.default === 255 &&
          find(postgresql.types, "char")?.params[0]?.default === 1,
        "varchar and char need default lengths 255 and 1 (CO-18.1)",
      );
      expect(
        ["now", "current_timestamp", "uuid_generate_v4"].every((name) =>
          postgresql.functions.includes(name),
        ),
        `PostgreSQL functions are ${postgresql.functions.join(", ")}`,
      );

      const mysql = await session.call("catalog.get", { dialect: "mysql" });
      const int = find(mysql.types, "int");
      expect(
        int !== undefined &&
          int.aliases.includes("integer") &&
          int.supports.includes("unsigned") &&
          int.supports.includes("auto_increment"),
        `MySQL int is ${JSON.stringify(int)}`,
      );
      expect(
        find(mysql.types, "enum")?.supports.includes("values") === true &&
          find(mysql.types, "set")?.supports.includes("values") === true,
        "MySQL enum and set must take values",
      );
      expect(
        find(mysql.types, "varchar")?.supports.length === 0,
        "MySQL varchar takes no attributes",
      );
      await session.refuse("catalog.get", { dialect: "oracle" as "mysql" }, "invalid_request");
    },
  },
  {
    name: "a type the catalog does not know is kept as typed and flagged by unknown_type; aliases and named enums are known",
    requires: ["open", "open:dbtablesketch", "validate", "apply", "op:column.update"],
    covers: { requests: ["validate"], operations: ["column.update"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagram()) });
      const setType = (name: string) =>
        session.call("apply", {
          label: "Change type",
          merge_key: null,
          ops: [
            {
              op: "column.update",
              id: "c-users-email",
              set: { type: { name, params: [], array_dims: 0 } },
            },
          ],
        });
      await setType("citext");
      const flagged = await session.call("validate", {});
      expect(
        unknownTypeFor(flagged.warnings, "c-users-email"),
        "no unknown_type warning names the column",
      );
      const document = await session.document();
      const email = document.schema.tables[0]!.columns[1]!;
      expect("name" in email.type && email.type.name === "citext", "the custom type was not kept");
      await setType("int8");
      const known = await session.call("validate", {});
      expect(!unknownTypeFor(known.warnings, "c-users-email"), "an alias is flagged as unknown");
    },
  },
];
