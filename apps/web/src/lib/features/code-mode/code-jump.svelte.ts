// Jumps between the code and the canvas (CM-07): a table selected on the canvas or in the Tables
// list puts the cursor at its name, and the cursor in a block selects its table or relationship.
// What one side was told to show is not taken for a choice of the person, so neither starts the
// other again.
import type { ChangeSet } from "@codemirror/state";
import type { DbmlBlock, DbmlBlockObject } from "@dbtablesketch/core-protocol";

import { untrack } from "svelte";

import { tableHeaderHeight } from "#lib/features/canvas-ui/table-geometry.ts";
import type { LayoutState } from "#lib/state/layout-state.svelte.ts";

import type { CodeSync } from "./code-sync.svelte.ts";

/** A cursor that rests this long in a block selects what stands there. */
export const cursorPauseMilliseconds = 120;

/** A table on either canvas and in either Tables list. */
const tableSelector = "[data-table-node], [data-table-item]";

/** The canvas beside the code: the open diagram's, or the design preview's. */
export type JumpCanvas = {
  /** The one table or relationship that is selected, null for none and for several. */
  selected: () => DbmlBlockObject | null;
  /** Whether the canvas is beside the code (Split). */
  isBesideCode: () => boolean;
  /** Puts the code on the page. */
  showCode: () => void;
  /** Selects an object, and pans to it when it is out of view. */
  show: (object: DbmlBlockObject) => void;
};

type LocatingSync = Pick<CodeSync, "hasEditor" | "isAhead" | "locate" | "jumpTo">;

const isSameObject = (first: DbmlBlockObject | null, second: DbmlBlockObject | null) =>
  first?.id === second?.id && first?.kind === second?.kind;

export class CodeJump {
  readonly #sync: LocatingSync;
  readonly #canvas: JumpCanvas;
  /** The block the cursor is known to be in: moving inside of it does nothing. */
  #block: Pick<DbmlBlock, "from" | "to"> | null = null;
  /** What the code selected on the canvas last. */
  #shownFromCode: DbmlBlockObject | null = null;
  #selected: DbmlBlockObject | null = null;
  #cursorTimer: ReturnType<typeof setTimeout> | undefined;
  /** Counts jumps, so one that was overtaken goes nowhere. */
  #jumpCount = 0;
  /** The table to show in the code once its editor is on the page. */
  #waitingTableId = $state<string | null>(null);

  constructor(sync: LocatingSync, canvas: JumpCanvas) {
    this.#sync = sync;
    this.#canvas = canvas;
  }

  /** Follows the canvas's selection; called while a component is made. */
  followCanvas(): void {
    $effect(() => {
      const selected = this.#canvas.selected();
      untrack(() => this.selectionChanged(selected));
    });
    $effect(() => {
      if (this.#sync.hasEditor && this.#waitingTableId !== null) {
        const tableId = this.#waitingTableId;
        this.#waitingTableId = null;
        untrack(() => void this.#jumpToTable(tableId, true));
      }
    });
    $effect(() => {
      if (!this.#sync.hasEditor) {
        this.#stop();
      }
    });
    $effect(() => {
      const followClick = (event: MouseEvent) => this.#clicked(event.target);
      document.addEventListener("click", followClick);
      return () => document.removeEventListener("click", followClick);
    });
  }

  /** A click on the table that is selected already goes to its block again. */
  #clicked(target: EventTarget | null): void {
    const table = target instanceof Element ? target.closest<HTMLElement>(tableSelector) : null;
    const tableId = table?.dataset.tableNode ?? table?.dataset.tableItem;
    if (
      tableId !== undefined &&
      this.#sync.hasEditor &&
      this.#selected?.kind === "table" &&
      this.#selected.id === tableId &&
      !(target as Element).closest("input, textarea, select")
    ) {
      void this.#jumpToTable(tableId, false);
    }
  }

  /** Another object is selected, by the person or by `show`. */
  selectionChanged(selected: DbmlBlockObject | null): void {
    if (isSameObject(selected, this.#selected)) {
      return;
    }
    this.#selected = selected;
    if (selected !== null && isSameObject(selected, this.#shownFromCode)) {
      return;
    }
    this.#stop();
    if (selected?.kind === "table" && this.#sync.hasEditor) {
      void this.#jumpToTable(selected.id, false);
    }
  }

  /** Show in code: opens Split when it is not open, and focuses the editor at the table. */
  showInCode(tableId: string): void {
    this.#stop();
    this.#canvas.showCode();
    this.#waitingTableId = tableId;
  }

  /** The text changed, so the known block has moved. */
  textChanged(changes: ChangeSet): void {
    if (this.#block) {
      const { from, to } = this.#block;
      this.#block = { from: changes.mapPos(from, 1), to: changes.mapPos(to, -1) };
    }
  }

  /** The person moved the cursor in the code. */
  cursorMoved(position: () => number): void {
    clearTimeout(this.#cursorTimer);
    // A jump from the canvas would take the cursor away from where it was put.
    this.#jumpCount += 1;
    if (!this.#canvas.isBesideCode()) {
      return;
    }
    this.#cursorTimer = setTimeout(
      () => void this.#followCursor(position),
      cursorPauseMilliseconds,
    );
  }

  async #followCursor(position: () => number): Promise<void> {
    const isInBlock = ({ from, to }: Pick<DbmlBlock, "from" | "to">) =>
      from <= position() && position() <= to;
    if (this.#block && isInBlock(this.#block)) {
      return;
    }
    this.#block = null;
    if (this.#sync.isAhead) {
      // Typing goes to the diagram after its own pause, not earlier for this.
      this.cursorMoved(position);
      return;
    }
    const jump = this.#jumpCount;
    const block = await this.#sync.locate({ position });
    if (jump !== this.#jumpCount || !block || !isInBlock(block)) {
      return;
    }
    if (block.object === null) {
      return;
    }
    this.#block = block;
    this.#shownFromCode = block.object;
    if (!isSameObject(block.object, this.#selected)) {
      this.#canvas.show(block.object);
    }
  }

  async #jumpToTable(tableId: string, isFocused: boolean): Promise<void> {
    this.#jumpCount += 1;
    const jump = this.#jumpCount;
    const block = await this.#sync.locate({ table: tableId });
    if (jump === this.#jumpCount && block) {
      this.#sync.jumpTo(block.name_from, { isFocused });
      this.#block = block;
    }
  }

  /** Forgets where both sides are. */
  #stop(): void {
    clearTimeout(this.#cursorTimer);
    this.#jumpCount += 1;
    this.#block = null;
    this.#shownFromCode = null;
  }
}

/** Split, or Code where there is no room for both. */
export function showCodeBesideCanvas(
  layout: Pick<LayoutState, "isSplitOffered" | "setView">,
): void {
  layout.setView(layout.isSplitOffered ? "split" : "code");
}

/** Boxes and views in diagram units. */
type Box = { x: number; y: number; w: number; h: number };

/** Whether the middle of a table's header is in the view. */
export function isHeaderInView(table: Pick<Box, "x" | "y" | "w">, view: Box): boolean {
  const x = table.x + table.w / 2;
  const y = table.y + tableHeaderHeight / 2;
  return x >= view.x && x <= view.x + view.w && y >= view.y && y <= view.y + view.h;
}
