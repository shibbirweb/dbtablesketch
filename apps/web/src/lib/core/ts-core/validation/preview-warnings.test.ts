// The design preview's three extra warnings in the core (EX-12.4): a `<name>_id` column with no
// relationship (with the column the preview's "Link to" fix would link it to), a foreign key
// column without an index and a one-to-one relationship whose `from` column is not unique, each
// worded as the preview's Issues panel words it.
import type { Column, Diagram, Issue, Table } from "@dbtablesketch/core-protocol";
import { blogDiagram } from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import blogFixtureText from "../../../../../tests/design-parity/fixtures/blog.dbts.json?raw";
import onlineShopFixtureText from "../../../../../tests/design-parity/fixtures/online-shop.dbts.json?raw";
import { PreviewDiagram } from "#lib/features/design-preview/preview-diagram.svelte.ts";
import { diagramIssues } from "#lib/features/design-preview/preview-issues.ts";
import { previewSampleFor } from "#lib/features/design-preview/preview-samples.ts";

import { validateDocument } from "./index";

const previewCodes = [
  "id_column_without_relationship",
  "foreign_key_without_index",
  "one_to_one_not_unique",
] as const;

function warningsOf(document: Diagram, code: (typeof previewCodes)[number]): Issue[] {
  return validateDocument(document).warnings.filter((issue) => issue.code === code);
}

/** A copy of the blog's `posts.id` column with another id and name. */
function columnNamed(id: string, name: string, extra: Partial<Column> = {}): Column {
  return { ...structuredClone(blogDiagram().schema.tables[1]!.columns[0]!), id, name, ...extra };
}

/** A table with an `id` primary key followed by the named columns. */
function tableNamed(name: string, columnNames: string[] = []): Table {
  const table = structuredClone(blogDiagram().schema.tables[1]!);
  return {
    ...table,
    id: `t-${name}`,
    name,
    columns: [
      columnNamed(`c-${name}-id`, "id", { primary_key: true }),
      ...columnNames.map((columnName) =>
        columnNamed(`c-${name}-${columnName}`, columnName, { primary_key: false }),
      ),
    ],
    indexes: [],
  };
}

/** The blog without its relationship: posts.user_id is a `<name>_id` column linked to nothing. */
function blogWithoutRelationship(): Diagram {
  const document = blogDiagram();
  document.schema.relationships = [];
  return document;
}

describe("id_column_without_relationship", () => {
  test("EX-12.4 a <name>_id column with no relationship is a warning naming the target's primary key", () => {
    expect(warningsOf(blogWithoutRelationship(), "id_column_without_relationship")).toEqual([
      {
        code: "id_column_without_relationship",
        message: "posts.user_id looks like a foreign key but has no relationship",
        object_ids: ["t-posts", "c-posts-user"],
        suggested_link: { table_id: "t-users", column_id: "c-users-id" },
      },
    ]);
  });

  test("EX-12.4 a <name>_id column with a relationship is not a warning", () => {
    expect(warningsOf(blogDiagram(), "id_column_without_relationship")).toEqual([]);
  });

  test("EX-12.4 the target is a table named <name>, <name>s, <name>es or <name> with y as ies, or the same table for parent_id", () => {
    const document = blogDiagram();
    document.schema.relationships = [];
    document.schema.tables = [
      tableNamed("person"),
      tableNamed("tags"),
      tableNamed("addresses"),
      tableNamed("categories", ["parent_id"]),
      tableNamed("entries", [
        "person_id",
        "tag_id",
        "address_id",
        "category_id",
        "parent_id",
        "unknown_id",
      ]),
    ];
    const links = warningsOf(document, "id_column_without_relationship").map((issue) => [
      issue.object_ids[1],
      issue.suggested_link,
    ]);
    expect(links).toEqual([
      ["c-categories-parent_id", { table_id: "t-categories", column_id: "c-categories-id" }],
      ["c-entries-person_id", { table_id: "t-person", column_id: "c-person-id" }],
      ["c-entries-tag_id", { table_id: "t-tags", column_id: "c-tags-id" }],
      ["c-entries-address_id", { table_id: "t-addresses", column_id: "c-addresses-id" }],
      ["c-entries-category_id", { table_id: "t-categories", column_id: "c-categories-id" }],
      ["c-entries-parent_id", { table_id: "t-entries", column_id: "c-entries-id" }],
    ]);
  });

  test("EX-12.4 a primary key <name>_id column and a target without a primary key are not warnings", () => {
    const primaryKeyColumn = blogWithoutRelationship();
    primaryKeyColumn.schema.tables[1]!.columns[1]!.primary_key = true;
    expect(warningsOf(primaryKeyColumn, "id_column_without_relationship")).toEqual([]);

    const primaryIndexPart = blogWithoutRelationship();
    primaryIndexPart.schema.tables[1]!.indexes[0]!.kind = "primary";
    expect(warningsOf(primaryIndexPart, "id_column_without_relationship")).toEqual([]);

    const targetWithoutKey = blogWithoutRelationship();
    targetWithoutKey.schema.tables[0]!.columns[0]!.primary_key = false;
    expect(warningsOf(targetWithoutKey, "id_column_without_relationship")).toEqual([]);
  });
});

describe("foreign_key_without_index", () => {
  /** The blog without the index on posts.user_id. */
  function blogWithoutIndex(): Diagram {
    const document = blogDiagram();
    document.schema.tables[1]!.indexes = [];
    return document;
  }

  test("EX-12.4 a foreign key column no index starts with is a warning on its table and column", () => {
    expect(warningsOf(blogWithoutIndex(), "foreign_key_without_index")).toEqual([
      {
        code: "foreign_key_without_index",
        message: "posts.user_id is a foreign key without an index",
        object_ids: ["t-posts", "c-posts-user"],
      },
    ]);
  });

  test("EX-12.4 an index, a unique or a primary key on the column clears it; an index it is second in does not", () => {
    expect(warningsOf(blogDiagram(), "foreign_key_without_index")).toEqual([]);

    const unique = blogWithoutIndex();
    unique.schema.tables[1]!.columns[1]!.unique = true;
    expect(warningsOf(unique, "foreign_key_without_index")).toEqual([]);

    const primaryKey = blogWithoutIndex();
    primaryKey.schema.tables[1]!.columns[1]!.primary_key = true;
    expect(warningsOf(primaryKey, "foreign_key_without_index")).toEqual([]);

    const secondPart = blogDiagram();
    secondPart.schema.tables[1]!.indexes[0]!.parts = [
      { column_id: "c-posts-id", order: "asc" },
      { column_id: "c-posts-user", order: "asc" },
    ];
    expect(warningsOf(secondPart, "foreign_key_without_index")).toHaveLength(1);
  });

  test("EX-12.4 each column of a composite primary key counts as indexed, as the preview's key type", () => {
    const document = blogDiagram();
    document.schema.tables[1]!.columns[0]!.primary_key = false;
    document.schema.tables[1]!.indexes = [
      {
        id: "i-posts-primary",
        name: null,
        kind: "primary",
        method: null,
        parts: [
          { column_id: "c-posts-id", order: "asc" },
          { column_id: "c-posts-user", order: "asc" },
        ],
        comment: "",
      },
    ];
    expect(warningsOf(document, "foreign_key_without_index")).toEqual([]);
  });

  test("EX-12.4 a column two relationships start from is listed once", () => {
    const document = blogWithoutIndex();
    const relationship = document.schema.relationships[0]!;
    document.schema.relationships.push({ ...structuredClone(relationship), id: "r-second" });
    expect(warningsOf(document, "foreign_key_without_index")).toHaveLength(1);
  });
});

describe("one_to_one_not_unique", () => {
  /** The blog with its relationship made one-to-one. */
  function blogOneToOne(): Diagram {
    const document = blogDiagram();
    document.schema.relationships[0]!.kind = "one_to_one";
    return document;
  }

  test("EX-12.4 a one-to-one relationship whose from column is not unique is a warning, table first", () => {
    expect(warningsOf(blogOneToOne(), "one_to_one_not_unique")).toEqual([
      {
        code: "one_to_one_not_unique",
        message: "posts.user_id is one-to-one but not unique",
        object_ids: ["t-posts", "c-posts-user", "r-user-posts"],
      },
    ]);
  });

  test("EX-12.4 a unique or primary key from column, a unique index of it alone and a many-to-one relationship are not warnings; a unique index of several columns is", () => {
    expect(warningsOf(blogDiagram(), "one_to_one_not_unique")).toEqual([]);

    const unique = blogOneToOne();
    unique.schema.tables[1]!.columns[1]!.unique = true;
    expect(warningsOf(unique, "one_to_one_not_unique")).toEqual([]);

    const primaryKey = blogOneToOne();
    primaryKey.schema.tables[1]!.columns[1]!.primary_key = true;
    expect(warningsOf(primaryKey, "one_to_one_not_unique")).toEqual([]);

    const uniqueIndex = blogOneToOne();
    uniqueIndex.schema.tables[1]!.indexes[0]!.kind = "unique";
    expect(warningsOf(uniqueIndex, "one_to_one_not_unique")).toEqual([]);

    const sharedUniqueIndex = blogOneToOne();
    sharedUniqueIndex.schema.tables[1]!.indexes[0]!.kind = "unique";
    sharedUniqueIndex.schema.tables[1]!.indexes[0]!.parts.push({
      column_id: "c-posts-id",
      order: "asc",
    });
    expect(warningsOf(sharedUniqueIndex, "one_to_one_not_unique")).toHaveLength(1);
  });
});

describe("the preview's samples", () => {
  const previewMessages: Record<(typeof previewCodes)[number], RegExp> = {
    id_column_without_relationship: /looks like a foreign key but has no relationship$/,
    foreign_key_without_index: /is a foreign key without an index$/,
    one_to_one_not_unique: /is one-to-one but not unique$/,
  };

  for (const [sampleId, fixtureText] of [
    ["online-shop", onlineShopFixtureText],
    ["blog", blogFixtureText],
  ] as const) {
    test(`EX-12.4 the ${sampleId} sample gets the same three warnings on both editors`, () => {
      const document = JSON.parse(fixtureText) as Diagram;
      const previewIssues = diagramIssues(new PreviewDiagram(previewSampleFor(sampleId)));
      for (const code of previewCodes) {
        const real = warningsOf(document, code)
          .map((issue) => issue.message)
          .sort();
        const preview = previewIssues
          .map((issue) => issue.message)
          .filter((message) => previewMessages[code].test(message))
          .sort();
        expect(real, code).toEqual(preview);
      }
    });
  }

  test("EX-12.4 each unlinked column's suggested link names the preview's Link to target", () => {
    const document = JSON.parse(onlineShopFixtureText) as Diagram;
    const tableNames = new Map(document.schema.tables.map((table) => [table.id, table]));
    const realFixes = warningsOf(document, "id_column_without_relationship")
      .map((issue) => {
        const table = tableNames.get(issue.suggested_link!.table_id)!;
        const column = table.columns.find(
          (candidate) => candidate.id === issue.suggested_link!.column_id,
        )!;
        return `Link to ${table.name}.${column.name}`;
      })
      .sort();
    const previewFixes = diagramIssues(new PreviewDiagram(previewSampleFor("online-shop")))
      .flatMap((issue) => (issue.fix?.label.startsWith("Link to ") ? [issue.fix.label] : []))
      .sort();
    expect(realFixes).toEqual(previewFixes);
  });
});
