// Compare mode's list (VH-08.1, VH-08.3) on the pairs the core's `diff` is proven on, its HTML
// rendered without a browser. Scrolling and keys are in tests/e2e/version-compare-list.spec.ts.
import type { RequestResult } from "@dbtablesketch/core-protocol";
import { render } from "svelte/server";
import { describe, expect, test } from "vitest";

import type { ChangeMark } from "#lib/features/canvas-ui/change-marks.ts";

import { changeListRows, listOffsets, listWindow, type ObjectRow } from "./change-list-rows.ts";
import ChangeList from "./change-list.svelte";
import { createChangeWords } from "./change-words.ts";
import { comparePair, pairNames } from "./compare-fixtures.ts";
import type { Comparison, DifferentObject } from "./compare-marks.ts";

const doNothing = () => {};

function renderList(comparison: Comparison, isUnchangedShown = false): string {
  return render(ChangeList, {
    props: {
      comparison,
      baseName: "First draft",
      otherName: "the current diagram",
      isUnchangedShown,
      currentChangeIndex: null,
      onShowOnCanvas: doNothing,
    },
  }).body;
}

/** The text without the buttons: what follows each tag or comment. */
function textOf(html: string): string {
  return html
    .split("<button")
    .map((part, position) => (position === 0 ? part : (part.split("</button>")[1] ?? "")))
    .join("")
    .split("<")
    .map((part) => part.slice(part.indexOf(">") + 1))
    .join(" ")
    .replaceAll("&lt;", "<")
    .replaceAll("&amp;", "&")
    .replace(/\s+/g, " ")
    .trim();
}

/** Every row's cells as text: one for a heading, two for an object. */
function rowTexts(html: string): string[][] {
  return [...html.matchAll(/<tr[^>]*data-row-key[^>]*>(.*?)<\/tr>/gs)].map(([, row = ""]) =>
    [...row.matchAll(/<t[dh][^>]*>(.*?)<\/t[dh]>/gs)].map(([, cell = ""]) => textOf(cell)),
  );
}

const objectRows = (comparison: Comparison, isUnchangedShown = false): ObjectRow[] =>
  changeListRows(comparison, isUnchangedShown).filter((row) => row.type === "object");

describe("the list of the online shop pair", () => {
  const comparison = comparePair("online-shop");
  const rows = rowTexts(renderList(comparison));
  const rowWith = (text: string) => rows.find((cells) => cells.join(" | ").includes(text));

  test("VH-08.1 two headed columns, the older side on the left", () => {
    const head = /<thead>(.*?)<\/thead>/s.exec(renderList(comparison))?.[1] ?? "";
    expect(head.match(/<th[^>]*scope="col"/g)).toHaveLength(2);
    expect(textOf(head)).toBe("First draft the current diagram");
  });

  test("VH-08.1 an object is on the side that has it, with what happened to it", () => {
    expect(rowWith("Table wishlists")).toEqual(["Not there", "Added Table wishlists 5 columns"]);
    expect(rowWith("Table archived_orders")?.[0]).toMatch(/^Removed Table archived_orders /);
    expect(rowWith("Table archived_orders")?.[1]).toBe("Not there");
    expect(rowWith("Column last_seen_at")?.[0]).toBe("Not there");
    expect(rowWith("Index products_sku")?.[1]).toMatch(/^Added Index products_sku sku$/);
  });

  test("VH-08.1 a rename and a change are said in words", () => {
    expect(rowWith("Column email_address")).toEqual([
      "Column email varchar(255)",
      "Changed Column email_address varchar(320) email renamed to email_address email_address: varchar(255) to varchar(320)",
    ]);
    expect(rowWith("price_cents")?.[1]).toContain("price_cents: integer to bigint");
    expect(rowWith("Relationship orders.user_id to users.id")?.[1]).toContain(
      "on delete: restrict to cascade",
    );
    expect(rowWith("Table categories")?.[1]).toContain(
      "column order: id, name, slug to slug, name, id",
    );
    expect(rowWith("Table suppliers")?.[1]).toContain("group: Supply to none");
    expect(rowWith("Group Customers")?.[1]).toContain("Accounts renamed to Customers");
  });

  test("VH-08.1 what changed in a table is below it, then enums, groups and notes", () => {
    const names = rows.map((cells) => cells.at(-1) ?? "");
    const positionOf = (text: string) => names.findIndex((name) => name.includes(text));
    expect(positionOf("Column email_address")).toBeGreaterThan(positionOf("Table users"));
    expect(positionOf("Column email_address")).toBeLessThan(positionOf("Table orders"));
    const headings = rows.filter((cells) => cells.length === 1).map(([heading]) => heading);
    expect(headings).toEqual(["Tables", "Enums", "Groups", "Notes"]);
    // What is in a new table is not listed on its own.
    expect(rowWith("Column visibility")).toBeUndefined();
  });

  test("VH-08.1 unchanged tables are hidden until Show unchanged is on", () => {
    expect(rowWith("Table payments")).toBeUndefined();
    const allRows = rowTexts(renderList(comparison, true));
    const payments = allRows.find((cells) => cells[0]?.startsWith("Table payments"));
    expect(payments?.[1]).toBe(payments?.[0]);
    const tableIds = objectRows(comparison, true)
      .filter(({ object }) => object.kind === "table")
      .map(({ object }) => object.id);
    expect(tableIds.sort()).toEqual(comparison.document.schema.tables.map(({ id }) => id).sort());
  });

  test("VH-08.1 every object the canvas has can be shown there, by the name the bar uses", () => {
    const html = renderList(comparison);
    expect(html).toContain('aria-label="Show on canvas: Column email_address in users, changed"');
    expect(html).toContain('aria-label="Show on canvas: Table users"');
    expect(html.match(/<button/g)).toHaveLength(objectRows(comparison).length);
  });
});

describe.each(pairNames)("the list of %s", (pairName) => {
  const comparison = comparePair(pairName);

  test("VH-08.3 the bar's counts, the list's rows and the canvas's marks are the same changes", () => {
    const rows = objectRows(comparison);
    const countedRows = rows.filter((row) => row.changeIndex !== null);
    // Each change has one row.
    expect(countedRows.map((row) => row.changeIndex!).sort((a, b) => a - b)).toEqual(
      comparison.changes.map((_, changeIndex) => changeIndex),
    );
    const countOf = (mark: ChangeMark) => countedRows.filter((row) => row.mark === mark).length;
    expect({
      added: countOf("added"),
      changed: countOf("changed"),
      removed: countOf("removed"),
    }).toEqual(comparison.counts);

    // Every row has the mark of its object on the canvas, for the kinds the canvas marks.
    for (const row of rows) {
      const { kind } = row.object;
      if (kind !== "index" && kind !== "check" && kind !== "enum") {
        const drawnId = comparison.drawnIdOf({ ...row.object, name: null });
        expect(comparison.marks[kind].get(drawnId) ?? null).toBe(row.mark);
      }
    }
    // Every table, line, group and note the canvas marks has a row.
    for (const kind of ["table", "relationship", "group", "note"] as const) {
      const listedIds = rows
        .filter((row) => row.object.kind === kind && row.mark !== null)
        .map((row) => comparison.drawnIdOf({ ...row.object, name: null }));
      expect(listedIds.sort()).toEqual([...comparison.marks[kind].keys()].sort());
    }
  });

  test("VH-08.1 every change has words, and none is raw JSON", () => {
    const words = createChangeWords(comparison);
    for (const { object, mark } of comparison.changes) {
      expect(words.sideText(object, "base") === null).toBe(mark === "added");
      expect(words.sideText(object, "other") === null).toBe(mark === "removed");
      if (mark === "changed") {
        const lines = words.changeLines(object);
        expect(lines.length).toBeGreaterThan(0);
        for (const line of lines) {
          expect(line).not.toMatch(/[{}[\]]|undefined|\[object|: +to | to $/);
        }
      }
    }
  });
});

describe("the words of a change", () => {
  const comparison = comparePair("every-kind-changed");
  const words = createChangeWords(comparison);
  type FieldChange = RequestResult<"diff">["changed"][number]["changes"][number];

  function lineOf(id: string, field: string, before: unknown, after: unknown): string {
    const { object } = comparison.changes.find((change) => change.object.id === id)!;
    const changes: FieldChange[] = [{ field, before, after }];
    return words.changeLines({ ...object, changes } as DifferentObject).join(" | ");
  }

  test.each([
    ["t-users", "alias", null, "u", "alias: none to u"],
    ["t-users", "comment", "", "Who signs in", 'comment: none to "Who signs in"'],
    ["t-users", "records", null, { columns: [], rows: [[]] }, "sample data: none to 1 row"],
    ["t-users", "schema_id", "s-auth", null, "schema: auth to none"],
    ["c-users-email", "nullable", false, true, "allows NULL: no to yes"],
    ["c-users-email", "primary_key", true, false, "primary key: yes to no"],
    ["c-users-email", "unique", false, true, "unique: no to yes"],
    ["c-users-email", "auto_increment", false, true, "auto increment: no to yes"],
    ["c-users-email", "unsigned", false, true, "unsigned: no to yes"],
    [
      "c-users-email",
      "identity",
      null,
      { seed: 1, increment: 2 },
      "identity: none to starts at 1, step 2",
    ],
    [
      "c-users-email",
      "type",
      { name: "decimal", params: [8, 2], array_dims: 0 },
      { name: "decimal", params: [10, 2], array_dims: 1 },
      "email: decimal(8,2) to decimal(10,2)[]",
    ],
    [
      "c-users-email",
      "default",
      { kind: "null" },
      { kind: "string", value: "" },
      "default: NULL to ''",
    ],
    [
      "c-users-email",
      "default",
      { kind: "string", value: "now()" },
      { kind: "expression", value: "now()" },
      "default: 'now()' to now()",
    ],
    ["i-posts-user", "name", null, "by_user", "named by_user"],
    ["i-posts-user", "name", "by_user", null, "name by_user removed"],
    ["i-posts-user", "kind", "index", "unique", "kind: index to unique"],
    ["i-posts-user", "method", null, "btree", "method: none to btree"],
    [
      "i-posts-pair",
      "parts",
      [{ column_id: "c-posts-id", order: "asc" }],
      [
        { column_id: "c-posts-status", order: "desc", length: 10 },
        { expression: "lower(id)", order: "asc" },
      ],
      "columns: id to status(10) descending, lower(id)",
    ],
    ["k-users-id", "expression", "id > 0", "id >= 1", "expression: id > 0 to id >= 1"],
    ["r-user-posts", "kind", "many_to_one", "one_to_one", "kind: N:1 to 1:1"],
    ["r-user-posts", "from_optional", true, false, "posts end optional: yes to no"],
    ["r-user-posts", "to_optional", false, true, "users end optional: no to yes"],
    ["r-user-posts", "on_delete", null, "set_null", "on delete: default to set null"],
    ["r-user-posts", "on_update", "cascade", null, "on update: cascade to default"],
    [
      "r-user-posts",
      "from",
      { table_id: "t-posts", column_ids: ["c-posts-user"] },
      { table_id: "t-posts", column_ids: ["c-posts-id", "c-posts-user"] },
      "foreign key: posts.user_id to posts.(id, user_id)",
    ],
    [
      "r-user-posts",
      "to",
      { table_id: "t-users", column_ids: ["c-users-id"] },
      { table_id: "t-users", column_ids: ["c-users-email"] },
      "references: auth.users.id to users.email",
    ],
    ["n-todo", "group_id", null, "g-content", "group: none to Content"],
    ["n-todo", "content", "One", "Two", 'text: "One" to "Two"'],
    // The same text on both sides still says that something is another one.
    ["n-todo", "group_id", "g-content", "g-content", "group: another Content"],
    // A field this version has no words for.
    [
      "n-todo",
      "pinned_at",
      null,
      { page: 2, is_open: true, tags: ["a", "b"] },
      "pinned at: none to page 2, is open yes, tags a, b",
    ],
  ])("VH-08.1 %s: %s", (id, field, before, after, line) => {
    expect(lineOf(id, field, before, after)).toBe(line);
  });

  test("VH-08.1 an enum's values say which came, went, moved and have another comment", () => {
    const value = (name: string, comment = "") => ({ name, comment });
    expect(
      lineOf(
        "e-status",
        "values",
        [value("draft"), value("old"), value("live")],
        [value("live", "On the site"), value("draft"), value("review")],
      ),
    ).toBe(
      'values added: review | values removed: old | values in another order: live, draft, review | comment of live: none to "On the site"',
    );
  });

  test("VH-08.1 a long text is cut around its first difference", () => {
    const line = lineOf("n-todo", "content", `${"a".repeat(5000)}b`, `${"a".repeat(5000)}c`);
    expect(line).toBe(`text: "...${"a".repeat(24)}b" to "...${"a".repeat(24)}c"`);
  });
});

test("VH-08.1 of a long list only the rows near the view are drawn", () => {
  const rows = Array.from({ length: 5000 }, (_, changeIndex): ObjectRow => ({
    type: "object",
    key: `change-${changeIndex}`,
    object: { kind: "column", id: `${changeIndex}` },
    mark: "added",
    isInTable: true,
    changeIndex,
  }));
  const offsets = listOffsets(rows, new Map([["change-0", 100]]));
  const middle = listWindow(offsets, offsets[2500]!, 800);
  expect(middle.start).toBeLessThanOrEqual(2500);
  expect(middle.end).toBeGreaterThan(2500);
  expect(middle.end - middle.start).toBeLessThan(60);
  const drawnHeight = offsets[middle.end]! - offsets[middle.start]!;
  expect(middle.spaceAbove + drawnHeight + middle.spaceBelow).toBe(offsets[5000]);
  // A short list is whole.
  expect(listWindow(listOffsets(rows.slice(0, 80), new Map()), 0, 100)).toEqual({
    start: 0,
    end: 80,
    spaceAbove: 0,
    spaceBelow: 0,
  });
});

test("DB-09.3 a table outside the default schema is called with its schema", () => {
  const comparison = comparePair("every-kind-changed");
  const words = createChangeWords(comparison);
  const users = { kind: "table", id: "t-users" } as const;
  expect(words.sideText(users, "base")?.name).toBe("auth.users");
});
