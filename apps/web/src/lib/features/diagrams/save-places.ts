// Where Save as keeps a diagram and what the top bar's save status says (PG-11.1 to PG-11.3,
// decisions D4 and D8 of the saving plan). Pure functions, shared by the design preview and the
// real editor.
import { messages } from "#lib/i18n/en.ts";

import { describeSavedTime } from "./saved-time.ts";

/** Where Save as writes a diagram (PG-11.1, D4, D8 of the saving plan). */
export type SavePlace = "device" | "browser" | "download";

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
  | { kind: "saving"; place: SavePlace; fileName: string | null }
  | { kind: "unsaved"; place: SavePlace; fileName: string | null }
  | { kind: "saved"; place: SavePlace; fileName: string | null; savedAt: string };

/**
 * "saved 2 minutes ago · in this browser", "unsaved changes", "not saved yet". A linked file
 * (This device with a file name) adds no place: the top bar shows its folder and name (D9).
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
        : messages.savedAgo(describeSavedTime(status.savedAt, now));
  if (status.place === "device" && status.fileName !== null) {
    return stateText;
  }
  return `${stateText} · ${describeSavePlace(status.place, status.fileName)}`;
}

/** device: the file name; browser: "in this browser"; download: "in this browser and downloaded". */
export function describeSavePlace(place: SavePlace, fileName: string | null): string {
  const labels = messages.saveStatus;
  if (place === "browser") {
    return labels.inBrowser;
  }
  if (place === "download") {
    return labels.inBrowserAndDownloaded;
  }
  return fileName ?? labels.onThisDevice;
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
