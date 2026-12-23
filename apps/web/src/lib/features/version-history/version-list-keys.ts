// The keys of the History tab's list (VH-02.4). The list is one Tab stop: Up, Down, Home and End
// move between versions, and Shift+F10 or the menu key opens the version's menu. Enter is the
// row's own click.

export type VersionListAction = { kind: "move"; index: number } | { kind: "openMenu" };

type PressedKey = Pick<KeyboardEvent, "key" | "shiftKey" | "altKey" | "ctrlKey" | "metaKey">;

/** What a key does on the version at `index`; null leaves the key to the page. */
export function versionListAction(
  pressed: PressedKey,
  index: number,
  versionCount: number,
): VersionListAction | null {
  if (pressed.altKey || pressed.ctrlKey || pressed.metaKey) {
    return null;
  }
  if (pressed.key === "ContextMenu" || (pressed.key === "F10" && pressed.shiftKey)) {
    return { kind: "openMenu" };
  }
  const lastIndex = versionCount - 1;
  const targetIndexes: Record<string, number> = {
    ArrowUp: Math.max(index - 1, 0),
    ArrowDown: Math.min(index + 1, lastIndex),
    Home: 0,
    End: lastIndex,
  };
  const targetIndex = targetIndexes[pressed.key];
  return targetIndex === undefined ? null : { kind: "move", index: targetIndex };
}

/** The version focus was on last: its id, and its place for when it is deleted. */
export type ActiveVersion = { id: string; index: number };

/**
 * The place of the list's Tab stop: the version focus was on last, or the one that took its place
 * after a deletion; the newest at first, and -1 for an empty list.
 */
export function tabStopIndex(versionIds: string[], activeVersion: ActiveVersion | null): number {
  if (activeVersion === null) {
    return versionIds.length > 0 ? 0 : -1;
  }
  const activeIndex = versionIds.indexOf(activeVersion.id);
  return activeIndex === -1 ? Math.min(activeVersion.index, versionIds.length - 1) : activeIndex;
}

/**
 * Focuses the list's Tab stop, or Tag a version when the list is empty, after a dialog closes.
 * Returns false when the History tab is not on the page.
 */
export function focusVersionList(): boolean {
  const tabStop = document.querySelector<HTMLElement>("[data-version-tab-stop]");
  tabStop?.focus();
  return tabStop !== null;
}
