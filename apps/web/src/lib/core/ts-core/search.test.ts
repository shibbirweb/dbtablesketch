// The `qualified` search rule the command palette uses (NV-03.1): tables and `table.column` text
// that contain the query, in diagram order, with each column's type.
import { describe, expect, test } from "vitest";

import { blogDiagram } from "@dbtablesketch/core-protocol/conformance";

import { searchDocument } from "./search";

describe("searchDocument with the qualified rule", () => {
  test("NV-03.1 finds users.email for users.em, with its type", () => {
    expect(searchDocument(blogDiagram(), "users.em", 10, "qualified")).toEqual([
      {
        kind: "column",
        id: "c-users-email",
        table_id: "t-users",
        name: "email",
        score: 1,
        column_type: "varchar(255)",
      },
    ]);
  });

  test("NV-03.1 keeps diagram order: each table, then its columns", () => {
    const matches = searchDocument(blogDiagram(), "s", 50, "qualified");
    expect(matches.map((match) => match.id)).toEqual([
      "t-users",
      "c-users-id",
      "c-users-email",
      "t-posts",
      "c-posts-id",
      "c-posts-user",
    ]);
    expect(matches.find((match) => match.kind === "table")).not.toHaveProperty("column_type");
    expect(matches.find((match) => match.id === "c-users-id")?.column_type).toBe("bigint");
  });

  test("NV-03.1 ignores case and keeps the limit", () => {
    expect(
      searchDocument(blogDiagram(), "POSTS.", 1, "qualified").map((match) => match.id),
    ).toEqual(["c-posts-id"]);
  });

  test("NV-03.1 a blank query or letters only in order match nothing", () => {
    expect(searchDocument(blogDiagram(), "   ", 10, "qualified")).toEqual([]);
    expect(searchDocument(blogDiagram(), "usrs", 10, "qualified")).toEqual([]);
  });

  test("a named enum's column reads as the enum's name", () => {
    const diagram = blogDiagram();
    diagram.schema.enums.push({
      id: "e-status",
      schema_id: null,
      name: "post_status",
      values: [{ name: "draft", comment: "" }],
      comment: "",
    });
    diagram.schema.tables[1]!.columns[1]!.type = { enum_id: "e-status", array_dims: 1 };
    expect(searchDocument(diagram, "posts.user", 10, "qualified")[0]?.column_type).toBe(
      "post_status[]",
    );
  });
});
