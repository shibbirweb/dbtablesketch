// The way of a playground diagram through signing in (PG-03.1): the editor leaves for /login, which
// opens it again with `?move=1`. The address alone moves nothing, since it can come from someone
// else's link: the tab also needs the mark that Save to account left in it (D6 of the playground
// plan), which counts once.
export const moveSearchParameter = "move";
export const moveMarkKey = "dbtablesketch.save-to-account";

type MarkStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function tabStorage(): MarkStorage | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}

/** Leaves the tab's mark for this diagram, just before the editor leaves for signing in. */
export function markMoveRequested(diagramId: string, storage = tabStorage()): void {
  try {
    storage?.setItem(moveMarkKey, diagramId);
  } catch {
    // Without the mark the editor opens the diagram with its changes and moves nothing.
  }
}

/**
 * Whether the page was opened to finish the move of this diagram. Any playground editor takes the
 * mark away, so one left by a sign-in that was given up never counts later.
 */
export function takeMoveRequest(diagramId: string, address: URL, storage = tabStorage()): boolean {
  let markedDiagramId: string | null;
  try {
    markedDiagramId = storage?.getItem(moveMarkKey) ?? null;
    storage?.removeItem(moveMarkKey);
  } catch {
    return false;
  }
  return markedDiagramId === diagramId && address.searchParams.get(moveSearchParameter) === "1";
}

/** The sign-in page that leads back to the diagram and its move; both paths are resolved ones. */
export function signInAddressForMove(signInPath: string, diagramPath: string): string {
  const next = `${diagramPath}?${moveSearchParameter}=1`;
  return `${signInPath}?next=${encodeURIComponent(next)}`;
}
