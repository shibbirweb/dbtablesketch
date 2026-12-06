// The design preview's folder window for Save as > This device (D9 of the saving plan): the real
// browser window, so the owner sees their own folder's name. It only looks whether a file name is
// already in the folder; it never creates or writes anything.
import { isPickerCancelled } from "#lib/storage/file-storage.ts";

import type { PreviewFolder } from "./preview-saving.svelte.ts";

/** The parts of a folder handle the preview reads (Chromium only). */
type FolderHandle = {
  name: string;
  getFileHandle: (fileName: string) => Promise<unknown>;
};

/** `window.showDirectoryPicker` (Chromium only, so not in TypeScript's DOM types). */
export type ShowDirectoryPicker = (options: {
  id: string;
  mode: "read" | "readwrite";
}) => Promise<FolderHandle>;

function browserDirectoryPicker(): ShowDirectoryPicker | undefined {
  const browserWindow = globalThis as unknown as { showDirectoryPicker?: ShowDirectoryPicker };
  return browserWindow.showDirectoryPicker?.bind(globalThis);
}

/** Asks for a folder; null when the window is cancelled or the browser has none. */
export async function choosePreviewFolder(
  showDirectoryPicker: ShowDirectoryPicker | undefined = browserDirectoryPicker(),
): Promise<PreviewFolder | null> {
  if (showDirectoryPicker === undefined) {
    return null;
  }
  let folder: FolderHandle;
  try {
    folder = await showDirectoryPicker({ id: "dbtablesketch-save", mode: "readwrite" });
  } catch (error) {
    if (isPickerCancelled(error)) {
      return null;
    }
    throw error;
  }
  return {
    name: folder.name,
    hasFile: async (fileName) => {
      try {
        await folder.getFileHandle(fileName);
        return true;
      } catch (error) {
        if (error instanceof DOMException && error.name === "NotFoundError") {
          return false;
        }
        throw error;
      }
    },
  };
}
