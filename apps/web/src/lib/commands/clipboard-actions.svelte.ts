// Cut, copy, paste and duplicate (SE-03; 11-ui-architecture.md, Clipboard; 09-core-interface.md,
// `clipboard.copy` and `objects.paste`). Copy asks the core for the selection's clipboard payload:
// DBML text for text editors and chats, and our JSON, written as a web custom format where the
// browser has one and kept in browser storage keyed by a hash of the DBML, so pasting that text
// back restores the copy exactly, across tabs. A paste recreates the copy with new ids and unique
// names (`users_copy`, `users_copy_2`), 24 units further with each paste, and selects the copies,
// as the design preview does. Each change is one `session.apply`, so one undo step.
import type { Id } from "@dbtablesketch/core-protocol";
import { getContext, setContext } from "svelte";

import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { messages } from "#lib/i18n/en.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
import type { SelectionState } from "#lib/state/selection-state.svelte.ts";

import { applyEdit } from "./apply-edit.ts";
import type { SchemaPause } from "./schema-pause.ts";
import type { NoteAndGroupActions } from "./note-and-group-actions.ts";
import { pasteOffset, type TableActions } from "./table-actions.svelte.ts";

const contextKey = Symbol("clipboard-actions");
/** Our clipboard format for exact pasting, where the browser supports web custom formats. */
export const customClipboardType = "web application/x-dbtablesketch+json";
/** Browser storage key of the last copy: `{ hash, json }` (the stored-copy fallback). */
export const storedCopyKey = "dbtablesketch.clipboard";

type Dependencies = {
  session: CoreSession;
  index: DiagramIndex;
  selection: SelectionState;
  tables: TableActions;
  notesAndGroups: NoteAndGroupActions;
  isEditable: () => boolean;
  /** Why the schema cannot change now though the diagram can (CM-04.7). */
  schemaPause?: SchemaPause;
};

/** A copy: our JSON, its DBML and where its top left corner was. */
type Copy = { json: string; dbml: string; left: number; top: number; count: number };

/** A short hash of the DBML text, to recognize our own copy when it is pasted back (FNV-1a). */
export function textHash(text: string): string {
  let hash = 0x811c9dc5;
  for (let position = 0; position < text.length; position++) {
    hash ^= text.charCodeAt(position);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16);
}

/** Where a payload's objects start, and how many tables and notes it holds. */
function describeCopy(json: string): Pick<Copy, "left" | "top" | "count"> {
  const payload = JSON.parse(json) as {
    schema: { tables: unknown[]; notes: unknown[] };
    layout: Record<string, Record<string, { x: number; y: number }>>;
  };
  const places = ["tables", "groups", "notes"].flatMap((kind) =>
    Object.values(payload.layout[kind] ?? {}),
  );
  return {
    left: Math.min(...places.map((place) => place.x)),
    top: Math.min(...places.map((place) => place.y)),
    count: payload.schema.tables.length + payload.schema.notes.length,
  };
}

export class ClipboardActions {
  /** The last copy made here, so Paste works without reading the system clipboard. */
  lastCopy = $state.raw<Copy | null>(null);
  #pasteCount = 0;
  /** Whether the last copy reached the system clipboard (the browser allowed the write). */
  #isOnSystemClipboard = false;
  /** A copy still asking the core, so a paste right after it waits for it. */
  #pendingCopy: Promise<boolean> | null = null;
  readonly #dependencies: Dependencies;

  constructor(dependencies: Dependencies) {
    this.#dependencies = dependencies;
    this.lastCopy = this.#readStoredCopy();
  }

  /** The selected tables (the several-tables menu, Arrange). */
  selectedTableIds(): Id[] {
    const { selection, index } = this.#dependencies;
    return selection.selectedIds.filter((id) => index.get(id)?.kind === "table");
  }

  /**
   * What Ctrl/Cmd+C, X and D take, as in the design preview: the selected tables, a selected
   * group's tables (the group's menu says "Copy its tables"), or a selected note.
   */
  copiedIds(): Id[] {
    const { selection, index } = this.#dependencies;
    const [onlyId] = selection.selectedIds;
    const only = onlyId && selection.selectedIds.length === 1 ? index.get(onlyId) : undefined;
    if (only?.kind === "group") {
      return index.tablesOf(only.id).map((table) => table.id);
    }
    if (only?.kind === "note") {
      return [only.id];
    }
    return this.selectedTableIds();
  }

  /** Ctrl/Cmd+C (SE-03.1, SE-03.3): DBML text and our JSON on the clipboard. */
  async copy(ids: Id[] = this.copiedIds()): Promise<boolean> {
    if (ids.length === 0) {
      return false;
    }
    const copying = this.#copy(ids);
    this.#pendingCopy = copying;
    try {
      return await copying;
    } finally {
      if (this.#pendingCopy === copying) {
        this.#pendingCopy = null;
      }
    }
  }

  async #copy(ids: Id[]): Promise<boolean> {
    const copied = await this.#dependencies.session.copyToClipboard(ids).catch(() => null);
    if (!copied) {
      return false;
    }
    const copy: Copy = { ...copied, ...describeCopy(copied.json) };
    this.lastCopy = copy;
    this.#pasteCount = 0;
    this.#storeCopy(copy);
    this.#isOnSystemClipboard = await writeSystemClipboard(copy);
    toast(messages.clipboard.copied(copy.count));
    return true;
  }

  /**
   * Ctrl/Cmd+X: copies, then deletes the selection as one undo step, as the design preview does:
   * the tables or the note; a selected group's tables are copied and the group is deleted,
   * keeping them.
   */
  async cut(): Promise<void> {
    const { selection, index, tables, notesAndGroups } = this.#dependencies;
    const ids = this.copiedIds();
    const [selectedId] = selection.selectedIds;
    const selected = selectedId ? index.get(selectedId) : undefined;
    if (!(await this.copy(ids))) {
      return;
    }
    if (selected?.kind === "group") {
      await notesAndGroups.deleteGroup(selected.id);
    } else if (selected?.kind === "note") {
      await notesAndGroups.deleteNotes([selected.id]);
    } else {
      await tables.deleteTables(ids);
    }
    selection.clear();
  }

  /**
   * Text pasted on the canvas (the browser's paste event, SE-03.3): our own copy, recognized by
   * its DBML text, pastes exactly. Other text goes to the import flow once it exists (IM-01).
   */
  async pasteText(text: string): Promise<void> {
    // A paste right after a copy carries the clipboard's text from before that copy finished.
    if (this.#pendingCopy) {
      await this.#pendingCopy;
      if (this.lastCopy) {
        await this.#paste(this.lastCopy);
      }
      return;
    }
    const stored = this.#readStoredCopy();
    // When the browser refused the clipboard write, the text there is older: paste our copy.
    const copy =
      stored?.dbml === text
        ? stored
        : text === "" || !this.#isOnSystemClipboard
          ? this.lastCopy
          : null;
    if (copy) {
      await this.#paste(copy);
    }
  }

  /** Paste from the menus: the last copy made in this browser. */
  async pasteLastCopy(): Promise<void> {
    await this.#pendingCopy;
    const copy = this.lastCopy ?? this.#readStoredCopy();
    if (!copy) {
      toast(messages.clipboard.empty);
      return;
    }
    await this.#paste(copy);
  }

  /**
   * Ctrl/Cmd+D (SE-03.4): copies of the selection 24 units right of and below it, with the lines
   * between them; one table is duplicated without its lines (TB-06.2). The copies are selected.
   */
  async duplicate(): Promise<void> {
    const ids = this.copiedIds();
    if (ids.length === 0) {
      toast(messages.selectTableFirst);
      return;
    }
    if (ids.length === 1 && this.#dependencies.index.get(ids[0]!)?.kind === "table") {
      await this.#dependencies.tables.duplicateTable(ids[0]!);
      return;
    }
    const copied = await this.#dependencies.session.copyToClipboard(ids).catch(() => null);
    if (copied) {
      const copy = { ...copied, ...describeCopy(copied.json) };
      await this.#pasteAt(copy, pasteOffset, messages.clipboard.duplicated(copy.count));
    }
  }

  async #paste(copy: Copy): Promise<void> {
    this.#pasteCount += 1;
    await this.#pasteAt(
      copy,
      pasteOffset * this.#pasteCount,
      messages.clipboard.pasted(copy.count),
    );
  }

  /** One `objects.paste`, then the new tables are selected (SE-03.1). */
  async #pasteAt(copy: Copy, offset: number, label: string): Promise<void> {
    const { index, selection } = this.#dependencies;
    // A plain set read once, not state.
    // eslint-disable-next-line svelte/prefer-svelte-reactivity
    const before = new Set(index.entries.keys());
    const isPasted = await applyEdit(this.#dependencies, label, [
      {
        op: "objects.paste",
        json: copy.json,
        position: { x: copy.left + offset, y: copy.top + offset },
        // Always copy names, as the design preview's paste does (SE-03.1, owner 2026-12-02).
        name_copies: true,
      },
    ]);
    if (!isPasted) {
      return;
    }
    const pastedTableIds = index.tables
      .filter((entry) => !before.has(entry.id))
      .map((entry) => entry.id);
    // The copies are selected: the tables, or else the note (the design preview's).
    const pastedNoteId = [...index.entries.values()].find(
      (entry) => entry.kind === "note" && !before.has(entry.id),
    )?.id;
    if (pastedTableIds.length === 0 && pastedNoteId) {
      selection.select(pastedNoteId);
    } else {
      selection.selectMany(pastedTableIds);
    }
  }

  #storeCopy(copy: Copy): void {
    try {
      localStorage.setItem(
        storedCopyKey,
        JSON.stringify({ hash: textHash(copy.dbml), dbml: copy.dbml, json: copy.json }),
      );
    } catch {
      // Storage blocked or full: the copy still pastes in this tab.
    }
  }

  #readStoredCopy(): Copy | null {
    try {
      const stored = JSON.parse(localStorage.getItem(storedCopyKey) ?? "null") as {
        hash: string;
        dbml: string;
        json: string;
      } | null;
      if (!stored || stored.hash !== textHash(stored.dbml)) {
        return null;
      }
      return { json: stored.json, dbml: stored.dbml, ...describeCopy(stored.json) };
    } catch {
      return null;
    }
  }
}

/**
 * DBML as plain text, plus our JSON as a web custom format where the browser has them
 * (Chromium); a browser that refuses the write keeps the copy in this app only.
 */
async function writeSystemClipboard(copy: Copy): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.clipboard) {
    return false;
  }
  try {
    const items: Record<string, Blob> = {
      "text/plain": new Blob([copy.dbml], { type: "text/plain" }),
    };
    const canWriteCustom =
      typeof ClipboardItem !== "undefined" &&
      typeof ClipboardItem.supports === "function" &&
      ClipboardItem.supports(customClipboardType);
    if (canWriteCustom) {
      items[customClipboardType] = new Blob([copy.json], { type: customClipboardType });
      await navigator.clipboard.write([new ClipboardItem(items)]);
      return true;
    }
    await navigator.clipboard.writeText(copy.dbml);
    return true;
  } catch {
    // No permission or no focus: Paste in this app still has the copy.
    return false;
  }
}

export function provideClipboardActions(actions: ClipboardActions): ClipboardActions {
  return setContext(contextKey, actions);
}

export function useClipboardActions(): ClipboardActions {
  return getContext<ClipboardActions>(contextKey);
}
