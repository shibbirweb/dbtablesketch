// Where Save as keeps a diagram and what the top bar's save status says (PG-11.1 to PG-11.3,
// decisions D4 and D8 of the saving plan). Pure functions, shared by the design preview and the
// real editor.
import { messages } from "#lib/i18n/en.ts";
import type { StorageProblem } from "#lib/storage/storage-adapter.ts";

import { describeSavedTime } from "./saved-time.ts";

/** Where Save as writes a diagram (PG-11.1, D4, D8 of the saving plan). */
export type SavePlace = "device" | "browser" | "download";

/**
 * Where Save writes a diagram now, as the save status says it: a Save as place, or `server` for a
 * diagram saved on the server in server mode (SV-06.9), which Save as never offers.
 */
export type SaveStatusPlace = SavePlace | "server";

/** This device needs the File System Access API; Download is offered instead elsewhere (D8). */
export function savePlacesFor(canWriteFiles: boolean): SavePlace[] {
  return canWriteFiles ? ["device", "browser"] : ["browser", "download"];
}

/** The place the dialog selects: the one used last when it is offered, else the first offered. */
export function initialSavePlace(places: SavePlace[], lastPlace: SavePlace | null): SavePlace {
  if (lastPlace !== null && places.includes(lastPlace)) {
    return lastPlace;
  }
  // Browser is offered everywhere, so it stands in for an empty list.
  return places[0] ?? "browser";
}

/** What the save status in the top bar shows (PG-11.3). */
export type SaveStatus =
  | { kind: "never_saved" }
  | { kind: "saving"; place: SaveStatusPlace; fileName: string | null }
  | { kind: "unsaved"; place: SaveStatusPlace; fileName: string | null }
  /**
   * A server save failed (SV-06.11, server mode only): the changes are kept and tried again; the
   * reason is the top bar's hint.
   */
  | { kind: "not_saved"; place: SaveStatusPlace; fileName: string | null; reason: string }
  | { kind: "saved"; place: SaveStatusPlace; fileName: string | null; savedAt: string };

/**
 * "saved 2 minutes ago · in this browser", "unsaved changes", "not saved yet", "not saved" (a failed
 * server save, whose reason the top bar shows as a hint). A linked file
 * (This device with a file name) adds no place: the top bar shows its folder and name (D9). The
 * server adds no place either: in server mode every diagram is saved there (SV-06.9).
 */
export function describeSaveStatus(status: SaveStatus, now: Date): string {
  const labels = messages.saveStatus;
  if (status.kind === "never_saved") {
    return labels.neverSaved;
  }
  const stateText =
    status.kind === "saving"
      ? labels.saving
      : status.kind === "unsaved"
        ? labels.unsaved
        : status.kind === "not_saved"
          ? labels.notSaved
          : messages.savedAgo(describeSavedTime(status.savedAt, now));
  if (status.place === "server" || (status.place === "device" && status.fileName !== null)) {
    return stateText;
  }
  return `${stateText} · ${describeSavePlace(status.place, status.fileName)}`;
}

/**
 * device: the file name; browser: "in this browser"; download: "in this browser and downloaded";
 * server: "on this server".
 */
export function describeSavePlace(place: SaveStatusPlace, fileName: string | null): string {
  const labels = messages.saveStatus;
  if (place === "server") {
    return labels.onServer;
  }
  if (place === "browser") {
    return labels.inBrowser;
  }
  if (place === "download") {
    return labels.inBrowserAndDownloaded;
  }
  return fileName ?? labels.onThisDevice;
}

/**
 * Why a save or the diagram list failed, in words for the user. On the server (DM-03, D2 of the
 * server-saving plan) the sentences that would name the browser name the server instead.
 */
export function describeStorageProblem(problem: StorageProblem, isOnServer: boolean): string {
  if (isOnServer && (problem === "not_found" || problem === "failed")) {
    return messages.serverStorageProblems[problem];
  }
  return messages.storageProblems[problem];
}

/**
 * The file a linked diagram writes (PG-09.8, D9 and D10 of the saving plan): the folder chosen in
 * Save as > This device, or no folder for a file opened from the computer, whose folder browsers
 * never tell a page.
 */
export type LinkedFile = { folderName: string | null; fileName: string };

/** "Projects/orders.dbts.json", or "orders.dbts.json" when the folder is not known. */
export function linkedFilePath(linkedFile: LinkedFile): string {
  if (linkedFile.folderName === null) {
    return linkedFile.fileName;
  }
  return `${linkedFile.folderName}/${linkedFile.fileName}`;
}

/** The extension of a DBTableSketch diagram file. */
export const diagramFileExtension = ".dbts.json";

/** The file name Save as writes: the typed name with `.dbts.json` added when it is missing. */
export function diagramFileName(typedName: string): string {
  const name = typedName.trim();
  return name.toLowerCase().endsWith(diagramFileExtension)
    ? name
    : `${name}${diagramFileExtension}`;
}
