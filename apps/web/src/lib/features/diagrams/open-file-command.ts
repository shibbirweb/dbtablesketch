// Opens a chosen or dropped file in the editor (PG-09.1): checks it, hands it to the editor page
// for its diagram id and goes there. A file that cannot be opened says why in a toast.
import { goto } from "$app/navigation";
import { resolve } from "$app/paths";

import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { messages } from "#lib/i18n/en.ts";
import type { OpenedFile } from "#lib/storage/file-storage.ts";

import { checkOpenedFile, type OpenedFileHandOff } from "./opened-files.ts";

type OpenFileOptions = {
  handOff: OpenedFileHandOff;
  /** The diagram open in the editor, if any. */
  currentDiagramId?: string;
  /** Opens the file in the current editor when it holds the same diagram. */
  openHere?: (file: OpenedFile) => Promise<void>;
};

export async function openFileInEditor(
  file: OpenedFile | null,
  options: OpenFileOptions,
): Promise<void> {
  if (!file) {
    return;
  }
  const check = checkOpenedFile(file);
  if (!check.ok) {
    toast.error(messages.fileOpening.couldNotOpen, { description: check.message });
    return;
  }
  if (check.diagramId === options.currentDiagramId && options.openHere) {
    await options.openHere(file);
    return;
  }
  options.handOff.put(check.diagramId, file);
  await goto(resolve("/d/[id]", { id: check.diagramId }));
}
