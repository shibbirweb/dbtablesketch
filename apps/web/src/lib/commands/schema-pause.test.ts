import { describe, expect, test, vi } from "vitest";

import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import { SelectionState } from "#lib/state/selection-state.svelte.ts";

import { applyEdit } from "./apply-edit.ts";
import { CommandRegistry } from "./command-registry.ts";
import { withSchemaPause } from "./schema-pause.ts";

const reason = "Fix the errors in the code to edit the schema on the canvas.";

describe("while the code has errors", () => {
  test("CM-04.7 tables move and the schema stays, with the reason told", async () => {
    const apply = vi.fn(async () => ({}));
    const dependencies = {
      session: { apply } as unknown as CoreSession,
      selection: new SelectionState(),
      isEditable: () => true,
      schemaPause: () => reason,
    };
    const isMoved = await applyEdit(dependencies, "Move", [
      { op: "layout.move", moves: [{ id: "users", x: 1, y: 2 }] },
      { op: "layout.resize", id: "users", width: 300 },
    ]);
    expect(isMoved).toBe(true);
    const isRenamed = await applyEdit(dependencies, "Rename", [
      { op: "table.update", id: "users", set: { name: "people" } },
    ]);
    expect(isRenamed).toBe(false);
    expect(apply).toHaveBeenCalledOnce();
  });

  test("CM-04.7 commands that change the schema are unavailable and say why; the others go on", () => {
    let pauseReason: string | null = reason;
    const registry = new CommandRegistry();
    registry.register(
      ...withSchemaPause(
        [
          { id: "edit.addTable", label: "Add table", isAvailable: () => true },
          { id: "view.collapseAllTables", label: "Collapse", isAvailable: () => true },
        ],
        () => pauseReason,
      ),
    );
    expect(registry.isAvailable("edit.addTable")).toBe(false);
    expect(registry.find("edit.addTable")?.unavailableReason?.()).toBe(reason);
    expect(registry.isAvailable("view.collapseAllTables")).toBe(true);
    pauseReason = null;
    expect(registry.isAvailable("edit.addTable")).toBe(true);
  });
});
