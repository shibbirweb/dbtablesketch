// Dragging a row by its grip to a new place in a list of the Tables panel: columns (CO-13.1,
// CO-13.3) and composite indexes (IX-03.1). The dragged row is lifted and follows the pointer,
// kept inside its own list; the other rows move aside live, so the open slot shows where it will
// land and no gap stays where it was. The drop saves one undo step; Escape or a cancelled pointer
// puts every row back. Canvas rows are not reorder targets: dragging there draws relationships.

/** A row's place in its list when the drag started, in pixels from the list's top. */
export type RowBounds = { top: number; bottom: number };

/** The row's offset, kept so the dragged row never leaves its list. */
export function clampedOffset(rows: RowBounds[], fromIndex: number, offset: number): number {
  const dragged = rows[fromIndex];
  const first = rows[0];
  const last = rows.at(-1);
  if (!dragged || !first || !last) {
    return 0;
  }
  return Math.min(Math.max(offset, first.top - dragged.top), last.bottom - dragged.bottom);
}

/**
 * Where the row lands: a row above it moves below once the dragged row's top passes its middle,
 * and a row below it moves above once the dragged row's bottom passes its middle, so the first
 * and last places are reached at the list's edges.
 */
export function targetIndexFor(rows: RowBounds[], fromIndex: number, offset: number): number {
  const dragged = rows[fromIndex];
  if (!dragged) {
    return fromIndex;
  }
  const draggedTop = dragged.top + offset;
  const draggedBottom = dragged.bottom + offset;
  return rows.filter((row, index) => {
    const middle = (row.top + row.bottom) / 2;
    if (index < fromIndex) {
      return draggedTop > middle;
    }
    return index > fromIndex && draggedBottom > middle;
  }).length;
}

/** The space one row takes: its height and the gap to the next row. */
function slotHeight(rows: RowBounds[], fromIndex: number): number {
  const dragged = rows[fromIndex]!;
  const gap = rows.length > 1 ? Math.max(0, rows[1]!.top - rows[0]!.bottom) : 0;
  return dragged.bottom - dragged.top + gap;
}

/**
 * How far each row moves aside while the dragged row would land at `targetIndex`: the rows
 * between its old and new place move one slot towards the old place. The dragged row's own entry
 * is 0 (it follows the pointer instead).
 */
export function rowShifts(rows: RowBounds[], fromIndex: number, targetIndex: number): number[] {
  if (!rows[fromIndex]) {
    return rows.map(() => 0);
  }
  const slot = slotHeight(rows, fromIndex);
  return rows.map((_row, index) => {
    if (index === fromIndex) {
      return 0;
    }
    if (fromIndex < index && index <= targetIndex) {
      return -slot;
    }
    if (targetIndex <= index && index < fromIndex) {
      return slot;
    }
    return 0;
  });
}

/** The open slot's top and height, from the list's top: where the row will land. */
export function openSlot(
  rows: RowBounds[],
  fromIndex: number,
  targetIndex: number,
): { top: number; height: number } {
  const dragged = rows[fromIndex];
  if (!dragged) {
    return { top: 0, height: 0 };
  }
  const height = dragged.bottom - dragged.top;
  if (targetIndex <= fromIndex) {
    return { top: rows[targetIndex]!.top, height };
  }
  return { top: rows[targetIndex]!.bottom - height, height };
}

type ActiveDrag = {
  rowId: string;
  fromIndex: number;
  startY: number;
  rows: RowBounds[];
};

export class RowReorderDrag {
  /** The row being dragged, or null. */
  rowId = $state<string | null>(null);
  /** How far the dragged row has moved from its place, in pixels, kept inside the list. */
  offsetY = $state(0);
  /** The index the row will have after the drop. */
  targetIndex = $state(0);
  /** How far each row has moved aside, in list order. */
  shifts = $state.raw<number[]>([]);
  /** Where the row will land, from the top of the list. */
  slot = $state({ top: 0, height: 0 });

  private activeDrag: ActiveDrag | null = null;
  private stopListening: (() => void) | null = null;

  constructor(
    /** Selects the list's rows inside the list element: `:scope > [data-column-editor]`. */
    private readonly rowSelector: string,
    private readonly onDrop: (rowId: string, toIndex: number) => void,
  ) {}

  /** How far the row at `index` is moved: the pointer's offset for the dragged row. */
  shiftOf(index: number, rowId: string): number {
    if (this.rowId === null) {
      return 0;
    }
    return rowId === this.rowId ? this.offsetY : (this.shifts[index] ?? 0);
  }

  /** Starts a drag from a row's grip. */
  start(event: PointerEvent, listElement: HTMLElement, rowId: string, fromIndex: number) {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const listTop = listElement.getBoundingClientRect().top;
    const rows = [...listElement.querySelectorAll<HTMLElement>(this.rowSelector)].map((row) => {
      const bounds = row.getBoundingClientRect();
      return { top: bounds.top - listTop, bottom: bounds.bottom - listTop };
    });
    this.activeDrag = { rowId, fromIndex, startY: event.clientY, rows };
    this.rowId = rowId;
    this.offsetY = 0;
    this.targetIndex = fromIndex;
    this.shifts = rows.map(() => 0);
    this.slot = openSlot(rows, fromIndex, fromIndex);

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
    if (!drag) {
      return;
    }
    this.offsetY = clampedOffset(drag.rows, drag.fromIndex, event.clientY - drag.startY);
    const targetIndex = targetIndexFor(drag.rows, drag.fromIndex, this.offsetY);
    if (targetIndex !== this.targetIndex) {
      this.targetIndex = targetIndex;
      this.shifts = rowShifts(drag.rows, drag.fromIndex, targetIndex);
      this.slot = openSlot(drag.rows, drag.fromIndex, targetIndex);
    }
  }

  private finish(shouldDrop: boolean) {
    const drag = this.activeDrag;
    this.stopListening?.();
    this.stopListening = null;
    this.activeDrag = null;
    this.rowId = null;
    this.offsetY = 0;
    this.shifts = [];
    if (shouldDrop && drag && this.targetIndex !== drag.fromIndex) {
      this.onDrop(drag.rowId, this.targetIndex);
    }
  }
}
