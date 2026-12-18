// The line color on the relationship actions (RL-13.1): a palette hex or null goes to the core as
// one `relationship.update`, one undo step, and the same color sends nothing.
import type { Operation, Relationship } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import { SelectionState } from "#lib/state/selection-state.svelte.ts";

import { RelationshipActions } from "./relationship-actions.svelte.ts";

type AppliedEdit = { label: string; operations: Operation[] };

function actionsWithRecordedEdits() {
  const appliedEdits: AppliedEdit[] = [];
  const session = {
    apply: async (label: string, operations: Operation[]) => {
      appliedEdits.push({ label, operations });
    },
  } as unknown as CoreSession;
  const actions = new RelationshipActions({
    session,
    selection: new SelectionState(),
    isEditable: () => true,
  });
  return { actions, appliedEdits };
}

function relationshipWithColor(color: string | null): Relationship {
  return {
    id: "relationship-orders-customers",
    name: null,
    kind: "many_to_one",
    from: { table_id: "table-orders", column_ids: ["column-customer-id"] },
    to: { table_id: "table-customers", column_ids: ["column-id"] },
    from_optional: false,
    to_optional: false,
    on_delete: null,
    on_update: null,
    color,
    comment: "",
  };
}

describe("the line color", () => {
  test("RL-13.1 choosing a color sends its hex as one relationship.update", async () => {
    const { actions, appliedEdits } = actionsWithRecordedEdits();
    await actions.setColor(relationshipWithColor(null), "#0d9488");
    expect(appliedEdits).toHaveLength(1);
    expect(appliedEdits[0]!.operations).toEqual([
      { op: "relationship.update", id: "relationship-orders-customers", set: { color: "#0d9488" } },
    ]);
  });

  test("RL-13.1 Default clears the color with null", async () => {
    const { actions, appliedEdits } = actionsWithRecordedEdits();
    await actions.setColor(relationshipWithColor("#0d9488"), null);
    expect(appliedEdits.map((edit) => edit.operations)).toEqual([
      [{ op: "relationship.update", id: "relationship-orders-customers", set: { color: null } }],
    ]);
  });

  test("RL-13.1 the same color, in any letter case, sends nothing", async () => {
    const { actions, appliedEdits } = actionsWithRecordedEdits();
    await actions.setColor(relationshipWithColor("#0D9488"), "#0d9488");
    await actions.setColor(relationshipWithColor(null), null);
    expect(appliedEdits).toEqual([]);
  });
});
