// Adding a sticky note and grouping tables from the canvas toolbar and keys, as the design preview
// does (CV-11.1): Note (N) adds an empty yellow note in the middle of the view, Group (Ctrl/Cmd+G)
// puts the selected tables in a new group named `Group N` with the next group color (GR-01.2,
// GR-07). Each is one `session.apply`, so one undo step. Editing notes and groups comes with
// their slice.
import type { Id } from "@dbtablesketch/core-protocol";
import { tableColorPalette } from "@dbtablesketch/core-protocol";

import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { newObjectId } from "#lib/core";
import { messages } from "#lib/i18n/en.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
import type { SelectionState } from "#lib/state/selection-state.svelte.ts";

import { applyEdit } from "./apply-edit.ts";

type Dependencies = {
  session: CoreSession;
  index: DiagramIndex;
  selection: SelectionState;
  isEditable: () => boolean;
};

/** The color after the last group's, from the blue of an empty diagram (GR-09, the preview's). */
export function nextGroupColor(lastGroupColor: string | null | undefined): string {
  const position = tableColorPalette.findIndex(
    (color) => color.hex === lastGroupColor?.toLowerCase(),
  );
  return tableColorPalette[(position + 1) % tableColorPalette.length]!.hex;
}

export class NoteAndGroupActions {
  readonly #dependencies: Dependencies;

  constructor(dependencies: Dependencies) {
    this.#dependencies = dependencies;
  }

  /** An empty yellow note at a point, in the preview's small text (SN-01). */
  async addNoteAt(position: { x: number; y: number }): Promise<void> {
    await applyEdit(this.#dependencies, messages.noteAddedLabel, [
      {
        op: "note.add",
        note: { id: newObjectId(), content: "", color: "yellow", font_size: "s" },
        position: { x: Math.round(position.x), y: Math.round(position.y) },
      },
    ]);
  }

  /** The selected tables in a new group; with none selected, says how (GR-07). */
  async groupTables(tableIds: readonly Id[]): Promise<void> {
    const { index } = this.#dependencies;
    if (tableIds.length === 0) {
      toast(messages.selectTableToGroup);
      return;
    }
    const groups = [...index.entries.values()].filter((entry) => entry.kind === "group");
    let number = groups.length + 1;
    while (groups.some((group) => group.name === `Group ${number}`)) {
      number += 1;
    }
    const name = `Group ${number}`;
    await applyEdit(this.#dependencies, messages.groupAddedLabel(name), [
      {
        op: "group.add",
        group: { id: newObjectId(), name, color: nextGroupColor(groups.at(-1)?.color) },
        member_ids: [...tableIds],
      },
    ]);
  }
}
