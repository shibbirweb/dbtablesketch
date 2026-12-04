// The design preview clears attributes a column's new type cannot have, as the real editor does,
// and its fitted width counts MySQL's `unsigned` as the real canvas does (CO-08.1, TB-11.4).
import { describe, expect, test } from "vitest";

import { tableContentWidth } from "./canvas/table-geometry.ts";
import { PreviewDiagram } from "./preview-diagram.svelte.ts";
import { previewSampleFor } from "./preview-samples.ts";

function blogDiagram(): PreviewDiagram {
  return new PreviewDiagram(previewSampleFor("blog"));
}

describe("preview attributes on a type change", () => {
  test("CO-08.1 a text type clears auto increment and unsigned, and undo brings them back", () => {
    const diagram = blogDiagram();
    diagram.setColumnType("users", "users.id", "text");
    const column = diagram.column("users", "users.id");
    expect(column?.isAutoIncrement).toBeFalsy();
    expect(column?.isUnsigned).toBeFalsy();
    diagram.undo();
    const restoredColumn = diagram.column("users", "users.id");
    expect(restoredColumn?.type).toBe("int");
    expect(restoredColumn?.isAutoIncrement).toBe(true);
    expect(restoredColumn?.isUnsigned).toBe(true);
  });

  test("CO-08.1 a decimal type keeps unsigned on MySQL but clears auto increment", () => {
    const diagram = blogDiagram();
    diagram.setColumnType("users", "users.id", "decimal(10,2)");
    const column = diagram.column("users", "users.id");
    expect(column?.isAutoIncrement).toBeFalsy();
    expect(column?.isUnsigned).toBe(true);
  });

  test("CO-08.1 another integer type keeps both", () => {
    const diagram = blogDiagram();
    diagram.setColumnType("users", "users.id", "bigint");
    const column = diagram.column("users", "users.id");
    expect(column?.isAutoIncrement).toBe(true);
    expect(column?.isUnsigned).toBe(true);
  });

  test("CO-08.1 an enum type clears both", () => {
    const diagram = blogDiagram();
    diagram.setColumnType("users", "users.id", "enum");
    const column = diagram.column("users", "users.id");
    expect(column?.isAutoIncrement).toBeFalsy();
    expect(column?.isUnsigned).toBeFalsy();
  });
});

describe("preview fitted width", () => {
  test("TB-11.4 fitting a MySQL table counts unsigned after a number type", () => {
    const diagram = blogDiagram();
    const table = diagram.table("posts")!;
    const signedTable = {
      ...table,
      columns: table.columns.map((column) => ({ ...column, isUnsigned: undefined })),
    };
    expect(tableContentWidth(table, true)).toBeGreaterThan(tableContentWidth(signedTable, true));
    expect(tableContentWidth(table, false)).toBe(tableContentWidth(signedTable, true));
  });
});
