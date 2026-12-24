// Group and sticky note edits on the real canvas, as the design preview makes them (GR-01 to
// GR-10, SN-01 to SN-04): Note (N) adds an empty yellow note in the middle of the view, Group
// (Ctrl/Cmd+G) puts the selected tables in a new group named `Group N` with the next group color;
// groups are renamed, recolored, deleted (keeping their tables), reordered and filled through
// Move to group and the Group fields; notes are written, recolored, resized and given a text
// size. Each change is one `session.apply`, so one undo step, labelled in the preview's words.
// In the preview a group's region always hugs its tables, so membership changes only here, never
// by dragging a table (owner, 2026-12-02).
import type { Id, IndexEntry, Operation } from "@dbtablesketch/core-protocol";
import { tableColorPalette } from "@dbtablesketch/core-protocol";
import { getContext, setContext } from "svelte";

import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import {
  noteFontSizeToCore,
  type NoteBounds,
  type NoteColorName,
  type NoteFontSize,
} from "#lib/features/canvas-ui/note-styles.ts";
import { newObjectId } from "#lib/core";
import { messages } from "#lib/i18n/en.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
import type { SelectionState } from "#lib/state/selection-state.svelte.ts";

import { applyEdit, isSchemaEditable } from "./apply-edit.ts";
import type { SchemaPause } from "./schema-pause.ts";

type Dependencies = {
  session: CoreSession;
  index: DiagramIndex;
  selection: SelectionState;
  isEditable: () => boolean;
  /** Why the schema cannot change now though the diagram can (CM-04.7). */
  schemaPause?: SchemaPause;
};

const labels = messages.groupAndNoteLabels;
const contextKey = Symbol("note-and-group-actions");

/**
 * The color a new group takes (GR-09.4, the design preview's): the palette color after the last
 * group's, skipping colors other groups use while any is free, so two new groups never look the
 * same. The first group of a diagram is blue.
 */
export function nextGroupColor(groupColors: readonly (string | null)[]): string {
  const hexes = tableColorPalette.map((color) => color.hex as string);
  const lastColor = groupColors.at(-1)?.toLowerCase();
  const lastPosition = lastColor ? hexes.indexOf(lastColor) : -1;
  const startIndex = lastPosition + 1;
  const inTurn = [...hexes.slice(startIndex), ...hexes.slice(0, startIndex)];
  const usedColors = new Set(groupColors.map((color) => color?.toLowerCase()));
  return inTurn.find((color) => !usedColors.has(color)) ?? inTurn[0]!;
}

export class NoteAndGroupActions {
  readonly #dependencies: Dependencies;

  constructor(dependencies: Dependencies) {
    this.#dependencies = dependencies;
  }

  /** Whether the schema can be changed here now. */
  get isEditable(): boolean {
    return isSchemaEditable(this.#dependencies);
  }

  // --- Notes (SN-01 to SN-04) ---

  /** An empty yellow note at a point, in the preview's small text (SN-01); returns its id. */
  async addNoteAt(position: { x: number; y: number }): Promise<Id | null> {
    const noteId = newObjectId();
    const isAdded = await applyEdit(this.#dependencies, messages.noteAddedLabel, [
      {
        op: "note.add",
        note: { id: noteId, content: "", color: "yellow", font_size: "s" },
        position: { x: Math.round(position.x), y: Math.round(position.y) },
      },
    ]);
    return isAdded ? noteId : null;
  }

  async setNoteText(noteId: Id, text: string): Promise<void> {
    await this.#updateNote(noteId, { content: text }, labels.noteEdited);
  }

  async setNoteColor(noteId: Id, color: NoteColorName): Promise<void> {
    await this.#updateNote(noteId, { color }, labels.noteColor);
  }

  async setNoteFontSize(noteId: Id, fontSize: NoteFontSize): Promise<void> {
    await this.#updateNote(
      noteId,
      { font_size: noteFontSizeToCore[fontSize] },
      labels.noteFontSize,
    );
  }

  /** A note's new box after a resize (SN-04), as one undo step; returns whether it took. */
  async resizeNote(noteId: Id, bounds: NoteBounds): Promise<boolean> {
    return applyEdit(this.#dependencies, labels.noteResized, [
      {
        op: "layout.move",
        moves: [{ id: noteId, x: Math.round(bounds.x), y: Math.round(bounds.y) }],
      },
      {
        op: "layout.resize",
        id: noteId,
        width: Math.round(bounds.width),
        height: Math.round(bounds.height),
      },
    ]);
  }

  /** Moves a note to a position (a drag that ended); the merge key joins a run of nudges. */
  async moveNote(
    noteId: Id,
    position: { x: number; y: number },
    mergeKey: string | null = null,
  ): Promise<boolean> {
    return applyEdit(
      this.#dependencies,
      labels.noteMoved,
      [
        {
          op: "layout.move",
          moves: [{ id: noteId, x: Math.round(position.x), y: Math.round(position.y) }],
        },
      ],
      undefined,
      mergeKey,
    );
  }

  async deleteNotes(noteIds: readonly Id[]): Promise<void> {
    if (noteIds.length === 0) {
      return;
    }
    await applyEdit(
      this.#dependencies,
      labels.noteDeleted,
      noteIds.map((noteId): Operation => ({ op: "note.delete", id: noteId })),
    );
  }

  async #updateNote(noteId: Id, set: Record<string, unknown>, label: string): Promise<void> {
    await applyEdit(this.#dependencies, label, [{ op: "note.update", id: noteId, set }]);
  }

  // --- Groups (GR-01 to GR-10) ---

  /** The diagram's groups in their order (the Tables list's, GR-10). */
  groups(): IndexEntry[] {
    return [...this.#dependencies.index.entries.values()].filter((entry) => entry.kind === "group");
  }

  /**
   * The selected tables in a new group, moved out of other groups (GR-01.2, GR-07.1); with none
   * selected, says how. Returns the new group's id.
   */
  async groupTables(tableIds: readonly Id[]): Promise<Id | null> {
    if (tableIds.length === 0) {
      toast(messages.selectTableToGroup);
      return null;
    }
    const groups = this.groups();
    let number = groups.length + 1;
    while (groups.some((group) => group.name === `Group ${number}`)) {
      number += 1;
    }
    const name = `Group ${number}`;
    const groupId = newObjectId();
    const isAdded = await applyEdit(this.#dependencies, messages.groupAddedLabel(name), [
      {
        op: "group.add",
        group: { id: groupId, name, color: nextGroupColor(groups.map((group) => group.color)) },
        member_ids: [...tableIds],
      },
    ]);
    return isAdded ? groupId : null;
  }

  /** A new name; an empty name, or the same, keeps the old one (GR-09.2). */
  async renameGroup(groupId: Id, name: string): Promise<void> {
    const group = this.#dependencies.index.get(groupId);
    const trimmedName = name.trim();
    if (!group || trimmedName === "" || trimmedName === group.name) {
      return;
    }
    await applyEdit(this.#dependencies, labels.groupRenamed(group.name, trimmedName), [
      { op: "group.update", id: groupId, set: { name: trimmedName } },
    ]);
  }

  /** One of the 12 palette colors, by name (GR-05.2, GR-09.2). */
  async setGroupColor(groupId: Id, colorName: string): Promise<void> {
    const group = this.#dependencies.index.get(groupId);
    const color = tableColorPalette.find((candidate) => candidate.name === colorName);
    if (!group || !color || group.color?.toLowerCase() === color.hex) {
      return;
    }
    await applyEdit(this.#dependencies, labels.groupColor(group.name, color.name), [
      { op: "group.update", id: groupId, set: { color: color.hex } },
    ]);
  }

  /** Deletes a group and keeps its tables, ungrouped (GR-05.1, GR-09.3). */
  async deleteGroup(groupId: Id): Promise<void> {
    const group = this.#dependencies.index.get(groupId);
    if (!group) {
      return;
    }
    await applyEdit(this.#dependencies, labels.groupDeleted(group.name), [
      { op: "group.delete", id: groupId, members: "keep_members" },
    ]);
  }

  /** Moves a group to a place in the list of groups (GR-10.1). */
  async placeGroup(groupId: Id, toIndex: number): Promise<void> {
    const groups = this.groups();
    const fromIndex = groups.findIndex((group) => group.id === groupId);
    const boundedIndex = Math.max(0, Math.min(groups.length - 1, toIndex));
    const group = groups[fromIndex];
    if (!group || fromIndex === boundedIndex) {
      return;
    }
    await applyEdit(
      this.#dependencies,
      labels.groupPlaced(group.name, boundedIndex + 1, groups.length),
      [{ op: "group.move", id: groupId, index: boundedIndex }],
    );
  }

  /**
   * Moves tables into a group, or out of any group with null, as one undo step (Move to group,
   * the Group fields; GR-02.1, SE-06.2). Every group's other members stay.
   */
  async setTablesGroup(tableIds: readonly Id[], groupId: Id | null): Promise<void> {
    const { index } = this.#dependencies;
    const moving = tableIds.flatMap((tableId) => {
      const entry = index.get(tableId);
      return entry?.kind === "table" && entry.group_id !== groupId ? [entry] : [];
    });
    if (moving.length === 0) {
      return;
    }
    const movingIds = new Set(moving.map((entry) => entry.id));
    const membersOf = (memberGroupId: Id) =>
      [...index.entries.values()]
        .filter((entry) => entry.group_id === memberGroupId && !movingIds.has(entry.id))
        .map((entry) => entry.id);
    const operations: Operation[] = [];
    if (groupId) {
      operations.push({
        op: "group.set_members",
        id: groupId,
        member_ids: [...membersOf(groupId), ...movingIds],
      });
    } else {
      const leftGroupIds = new Set(moving.flatMap((entry) => entry.group_id ?? []));
      for (const leftGroupId of leftGroupIds) {
        operations.push({
          op: "group.set_members",
          id: leftGroupId,
          member_ids: membersOf(leftGroupId),
        });
      }
    }
    const group = groupId ? index.get(groupId) : undefined;
    const label =
      moving.length === 1 && tableIds.length === 1
        ? labels.tableToGroup(moving[0]!.name)
        : group
          ? labels.tablesToGroup(moving.length, group.name)
          : labels.tablesOutOfGroups(moving.length);
    await applyEdit(this.#dependencies, label, operations, moving[0]!.id);
  }
}

export function provideNoteAndGroupActions(actions: NoteAndGroupActions): NoteAndGroupActions {
  return setContext(contextKey, actions);
}

export function useNoteAndGroupActions(): NoteAndGroupActions {
  return getContext<NoteAndGroupActions>(contextKey);
}
