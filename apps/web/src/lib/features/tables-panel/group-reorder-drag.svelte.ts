// Dragging a group's folder by its grip to a new place among the folders of the Tables list
// (GR-10.1), as the design preview does: the folder follows the pointer, lifted over the others,
// and a line shows where it will land; the folders themselves do not move until the drop, which
// saves one undo step. Escape or a cancelled pointer puts everything back. The folders' places
// come from the list's row positions, not the page, since the list draws only the rows in view.

/** A folder's place in the list when the drag started, from the list's top, in pixels. */
export type FolderBounds = { top: number; bottom: number };

type ActiveDrag = {
  groupId: string;
  fromIndex: number;
  startY: number;
  folders: FolderBounds[];
  scroller: HTMLElement;
};

/** The index a folder lands at: the other folders whose middle is above the pointer. */
export function folderTargetIndex(
  folders: readonly FolderBounds[],
  fromIndex: number,
  pointerY: number,
): number {
  return folders.filter(
    (folder, index) => index !== fromIndex && (folder.top + folder.bottom) / 2 < pointerY,
  ).length;
}

/** The middle of the gap the folder would drop into, from the list's top. */
export function folderIndicatorTop(
  folders: readonly FolderBounds[],
  fromIndex: number,
  targetIndex: number,
): number {
  const otherFolders = folders.filter((_folder, index) => index !== fromIndex);
  const folderAfter = otherFolders[targetIndex];
  const folderBefore = otherFolders[targetIndex - 1];
  if (folderBefore && folderAfter) {
    return (folderBefore.bottom + folderAfter.top) / 2;
  }
  if (folderAfter) {
    return folderAfter.top - 2;
  }
  return (folderBefore?.bottom ?? 0) + 2;
}

export class GroupReorderDrag {
  /** The group being dragged, or null. */
  groupId = $state<string | null>(null);
  /** How far the dragged folder has moved from its place, in pixels. */
  offsetY = $state(0);
  /** The index the folder will have after the drop. */
  targetIndex = $state(0);
  /** The drop line's position from the top of the list, in pixels. */
  indicatorTop = $state(0);

  #activeDrag: ActiveDrag | null = null;
  #stopListening: (() => void) | null = null;
  readonly #onDrop: (groupId: string, toIndex: number) => void;

  constructor(onDrop: (groupId: string, toIndex: number) => void) {
    this.#onDrop = onDrop;
  }

  /** Starts a drag from a folder's grip; `scroller` is the list's scrolling element. */
  start(
    event: PointerEvent,
    scroller: HTMLElement,
    groupId: string,
    fromIndex: number,
    folders: FolderBounds[],
  ): void {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.#activeDrag = { groupId, fromIndex, startY: event.clientY, folders, scroller };
    this.groupId = groupId;
    this.offsetY = 0;
    this.targetIndex = fromIndex;
    this.indicatorTop = folderIndicatorTop(folders, fromIndex, fromIndex);

    const handle = event.currentTarget as HTMLElement;
    handle.setPointerCapture?.(event.pointerId);
    const move = (moveEvent: PointerEvent) => this.#move(moveEvent);
    const drop = () => this.#finish(true);
    const cancel = () => this.#finish(false);
    const cancelOnEscape = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key === "Escape") {
        keyEvent.preventDefault();
        keyEvent.stopPropagation();
        this.#finish(false);
      }
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", drop);
    handle.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", cancelOnEscape, true);
    this.#stopListening = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", drop);
      handle.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", cancelOnEscape, true);
      if (handle.hasPointerCapture?.(event.pointerId)) {
        handle.releasePointerCapture(event.pointerId);
      }
    };
  }

  #move(event: PointerEvent): void {
    const drag = this.#activeDrag;
    if (!drag) {
      return;
    }
    this.offsetY = event.clientY - drag.startY;
    const pointerY =
      event.clientY - drag.scroller.getBoundingClientRect().top + drag.scroller.scrollTop;
    this.targetIndex = folderTargetIndex(drag.folders, drag.fromIndex, pointerY);
    this.indicatorTop = folderIndicatorTop(drag.folders, drag.fromIndex, this.targetIndex);
  }

  #finish(shouldDrop: boolean): void {
    const drag = this.#activeDrag;
    this.#stopListening?.();
    this.#stopListening = null;
    this.#activeDrag = null;
    this.groupId = null;
    this.offsetY = 0;
    if (shouldDrop && drag && this.targetIndex !== drag.fromIndex) {
      this.#onDrop(drag.groupId, this.targetIndex);
    }
  }
}
