// The `enum_without_values` warning (CO-09.6): a column whose enum has no values yet is listed,
// worded as the design preview's Issues panel words it. The editor's side is in
// apps/web/tests/e2e/columns-empty-enum.spec.ts.
import type { ColumnType, Diagram } from "@dbtablesketch/core-protocol";
import { blogDiagram, blogDiagramWithEverything } from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { validateDocument } from "./index";

function emptyEnumWarnings(document: Diagram) {
  return validateDocument(document).warnings.filter(
    (issue) => issue.code === "enum_without_values",
  );
}

/** The blog in a dialect with users.email given another type. */
function blogWithEmailType(dialect: "mysql" | "postgresql", type: ColumnType): Diagram {
  const diagram = blogDiagram();
  diagram.dialect = dialect;
  diagram.schema.tables[0]!.columns[1]!.type = type;
  return diagram;
}

describe("enum_without_values", () => {
  test("CO-09.6 a MySQL enum or set column with no values is a warning on its table and column", () => {
    for (const name of ["enum", "set"]) {
      const withEmptyList = blogWithEmailType("mysql", {
        name,
        params: [],
        array_dims: 0,
        values: [],
      });
      const withoutList = blogWithEmailType("mysql", { name, params: [], array_dims: 0 });
      for (const document of [withEmptyList, withoutList]) {
        expect(emptyEnumWarnings(document)).toEqual([
          {
            code: "enum_without_values",
            message: "users.email is an enum with no values yet",
            object_ids: ["t-users", "c-users-email"],
          },
        ]);
      }
    }
  });

  test("CO-09.6 a MySQL enum with values and a type that takes no values are not warnings", () => {
    const withValues = blogWithEmailType("mysql", {
      name: "enum",
      params: [],
      array_dims: 0,
      values: ["draft"],
    });
    expect(emptyEnumWarnings(withValues)).toEqual([]);
    expect(emptyEnumWarnings(blogDiagram())).toEqual([]);
  });

  test("CO-09.6 every column using an empty PostgreSQL named enum is a warning naming the enum", () => {
    const document = blogDiagramWithEverything();
    document.schema.enums[0]!.values = [];
    document.schema.tables[0]!.columns[1]!.type = { enum_id: "e-status", array_dims: 0 };
    expect(emptyEnumWarnings(document)).toEqual([
      {
        code: "enum_without_values",
        message: "auth.users.email is an enum with no values yet",
        object_ids: ["t-users", "c-users-email", "e-status"],
      },
      {
        code: "enum_without_values",
        message: "posts.status is an enum with no values yet",
        object_ids: ["t-posts", "c-posts-status", "e-status"],
      },
    ]);
  });

  test("CO-09.6 an empty named enum no column uses is not a warning, as in the design preview", () => {
    // blogDiagramWithEverything has `unused`, an enum with no values and no columns.
    expect(emptyEnumWarnings(blogDiagramWithEverything())).toEqual([]);
  });
});
