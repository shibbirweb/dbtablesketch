// The diagram that was open last (PG-08.9), so opening the app without a diagram link reopens it.

export const lastDiagramStorageKey = "dbtablesketch.last-diagram";

type LastDiagramStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function browserStorage(): LastDiagramStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function rememberLastDiagram(diagramId: string, storage = browserStorage()): void {
  try {
    storage?.setItem(lastDiagramStorageKey, diagramId);
  } catch {
    // Remembering is a convenience; a full or blocked storage is ignored.
  }
}

export function lastDiagramId(storage = browserStorage()): string | null {
  try {
    return storage?.getItem(lastDiagramStorageKey) ?? null;
  } catch {
    return null;
  }
}

export function forgetLastDiagram(storage = browserStorage()): void {
  try {
    storage?.removeItem(lastDiagramStorageKey);
  } catch {
    // Ignored, as in rememberLastDiagram.
  }
}

/** The diagram to reopen: the remembered one when it is still saved here, else null (and forgotten). */
export function diagramToReopen(
  savedDiagramIds: readonly string[],
  storage = browserStorage(),
): string | null {
  const diagramId = lastDiagramId(storage);
  if (diagramId === null) {
    return null;
  }
  if (!savedDiagramIds.includes(diagramId)) {
    forgetLastDiagram(storage);
    return null;
  }
  return diagramId;
}
