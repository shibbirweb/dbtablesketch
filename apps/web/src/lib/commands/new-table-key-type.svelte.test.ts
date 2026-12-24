// A new table's `id` and a new column have the same type and sign in every dialect (TB-02.1), so a
// foreign key from the one to the other is valid (MySQL refuses one between `int unsigned` and
// `bigint`). Against the temporary TypeScript core in a real Web Worker.
import type { Dialect } from "@dbtablesketch/core-protocol";
import { afterEach, expect, test } from "vitest";

import { startCoreWorker } from "#lib/core";
import { CoreSession } from "#lib/state/core-session.svelte.ts";
import { DiagramEnums } from "#lib/state/diagram-enums.svelte.ts";
import { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
import { LayoutState } from "#lib/state/layout-state.svelte.ts";
import { SelectionState } from "#lib/state/selection-state.svelte.ts";
import { TypeCatalogState } from "#lib/state/type-catalog.svelte.ts";

import { ColumnActions } from "./column-actions.svelte.ts";
import { TableActions } from "./table-actions.svelte.ts";

const sessions: CoreSession[] = [];

afterEach(() => {
  for (const session of sessions.splice(0)) {
    session.close();
  }
});

const dialects: Dialect[] = ["mysql", "mariadb", "postgresql", "sqlite", "sqlserver"];

for (const dialect of dialects) {
  test(`TB-02.1 a new table's id and a new column have the same type and sign on ${dialect}`, async () => {
    const session = new CoreSession(startCoreWorker());
    sessions.push(session);
    await session.start("test");
    await session.create("Shop", dialect);
    const catalog = new TypeCatalogState();
    await catalog.load(session, dialect);
    const shared = {
      session,
      index: new DiagramIndex(),
      selection: new SelectionState(),
      isEditable: () => true,
    };
    const tableId = (await new TableActions({ ...shared, layout: new LayoutState() }).addTableAt({
      x: 0,
      y: 0,
    }))!;
    const columnActions = new ColumnActions({
      ...shared,
      catalog,
      namedEnums: new DiagramEnums(session),
    });
    await columnActions.addColumn(tableId);

    const detail = await session.objectDetail(tableId);
    const columns = detail.kind === "table" ? detail.table.columns : [];
    expect(columns).toHaveLength(2);
    const [key, added] = columns;
    expect(key).toMatchObject({ name: "id", primary_key: true });
    expect(added!.type).toEqual(key!.type);
    expect(added!.unsigned).toBe(key!.unsigned);
  });
}
