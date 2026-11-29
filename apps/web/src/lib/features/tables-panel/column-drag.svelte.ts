// Dragging a column by its grip to a new place in the Tables list (CO-13.1). The dragged row
// follows the pointer, lifted over the others, and a line shows where it will land; the rows
// themselves do not move until the drop, which saves one undo step. Escape or a cancelled
// pointer puts everything back. Canvas rows are not reorder targets: dragging there draws
// relationships.

type RowBounds = { top: number; bottom: number };

type ActiveDrag = {
  columnId: string;
  fromIndex: number;
  startY: number;
  /** Where each row was when the drag started, relative to the list, in list order. */
  rows: RowBounds[];
};

export class ColumnDrag {
  /** The column being dragged, or null. */
  columnId = $state<string | null>(null);
  /** How far the dragged row has moved from its place, in pixels. */
  offsetY = $state(0);
  /** The index the column will have after the drop. */
  targetIndex = $state(0);
  /** The drop line's position from the top of the list, in pixels. */
  indicatorTop = $state(0);

  private activeDrag: ActiveDrag | null = null;
  private listElement: HTMLElement | null = null;
  private onDrop: (columnId: string, toIndex: number) => void;
  private stopListening: (() => void) | null = null;

  constructor(onDrop: (columnId: string, toIndex: number) => void) {
    this.onDrop = onDrop;
  }

  /** Starts a drag from a column's grip; `listElement` holds the rows (`[data-column-editor]`). */
  start(event: PointerEvent, listElement: HTMLElement, columnId: string, fromIndex: number) {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const listTop = listElement.getBoundingClientRect().top;
    const rows = [
      ...listElement.querySelectorAll<HTMLElement>(":scope > [data-column-editor]"),
    ].map((row) => {
      const bounds = row.getBoundingClientRect();
      return { top: bounds.top - listTop, bottom: bounds.bottom - listTop };
    });
    this.listElement = listElement;
    this.activeDrag = { columnId, fromIndex, startY: event.clientY, rows };
    this.columnId = columnId;
    this.offsetY = 0;
    this.targetIndex = fromIndex;
    this.indicatorTop = this.indicatorTopFor(fromIndex);

    const handle = event.currentTarget as HTMLElement;
    handle.setPointerCapture?.(event.pointerId);
    const move = (moveEvent: PointerEvent) => this.move(moveEvent);
    const drop = () => this.finish(true);
    const cancel = () => this.finish(false);
    const cancelOnEscape = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key === "Escape") {
        keyEvent.preventDefault();
        keyEvent.stopPropagation();
        this.finish(false);
      }
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", drop);
    handle.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", cancelOnEscape, true);
    this.stopListening = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", drop);
      handle.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", cancelOnEscape, true);
      if (handle.hasPointerCapture?.(event.pointerId)) {
        handle.releasePointerCapture(event.pointerId);
      }
    };
  }

  private move(event: PointerEvent) {
    const drag = this.activeDrag;
    if (!drag || !this.listElement) {
      return;
    }
    this.offsetY = event.clientY - drag.startY;
    const pointerY = event.clientY - this.listElement.getBoundingClientRect().top;
    // The new index counts the other rows whose middle is above the pointer.
    const otherRows = drag.rows.filter((_row, index) => index !== drag.fromIndex);
    this.targetIndex = otherRows.filter((row) => (row.top + row.bottom) / 2 < pointerY).length;
    this.indicatorTop = this.indicatorTopFor(this.targetIndex);
  }

  /** The middle of the gap the column would drop into. */
  private indicatorTopFor(targetIndex: number): number {
    const drag = this.activeDrag;
    if (!drag) {
      return 0;
    }
    const otherRows = drag.rows.filter((_row, index) => index !== drag.fromIndex);
    const rowAfter = otherRows[targetIndex];
    const rowBefore = otherRows[targetIndex - 1];
    if (rowBefore && rowAfter) {
      return (rowBefore.bottom + rowAfter.top) / 2;
    }
    if (rowAfter) {
      return rowAfter.top - 2;
    }
    return (rowBefore?.bottom ?? 0) + 2;
  }

  private finish(shouldDrop: boolean) {
    const drag = this.activeDrag;
    this.stopListening?.();
    this.stopListening = null;
    this.activeDrag = null;
    this.listElement = null;
    this.columnId = null;
    this.offsetY = 0;
    if (shouldDrop && drag && this.targetIndex !== drag.fromIndex) {
      this.onDrop(drag.columnId, this.targetIndex);
    }
  }
}
