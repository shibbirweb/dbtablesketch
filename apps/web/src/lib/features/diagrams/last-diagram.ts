// The diagram that was open last (PG-08.9), so opening the app without a diagram link reopens it.
// The playground on a server remembers its own (DiagramPlace.rememberedName).
import type { DiagramPlace } from "#lib/storage/diagram-place.ts";

export const lastDiagramStorageKey = "dbtablesketch.last-diagram";

type RememberingPlace = Pick<DiagramPlace, "rememberedName">;
type LastDiagramStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function browserStorage(): LastDiagramStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function rememberLastDiagram(
  diagramId: string,
  place: RememberingPlace,
  storage = browserStorage(),
): void {
  try {
    storage?.setItem(place.rememberedName(lastDiagramStorageKey), diagramId);
  } catch {
    // Remembering is a convenience; a full or blocked storage is ignored.
  }
}

export function lastDiagramId(place: RememberingPlace, storage = browserStorage()): string | null {
  try {
    return storage?.getItem(place.rememberedName(lastDiagramStorageKey)) ?? null;
  } catch {
    return null;
  }
}

export function forgetLastDiagram(place: RememberingPlace, storage = browserStorage()): void {
  try {
    storage?.removeItem(place.rememberedName(lastDiagramStorageKey));
  } catch {
    // Ignored, as in rememberLastDiagram.
  }
}

/** The diagram to reopen: the remembered one when it is still saved here, else null (and forgotten). */
export function diagramToReopen(
  savedDiagramIds: readonly string[],
  place: RememberingPlace,
  storage = browserStorage(),
): string | null {
  const diagramId = lastDiagramId(place, storage);
  if (diagramId === null) {
    return null;
  }
  if (!savedDiagramIds.includes(diagramId)) {
    forgetLastDiagram(place, storage);
    return null;
  }
  return diagramId;
}
