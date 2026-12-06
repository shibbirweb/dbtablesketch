// Opens a chosen or dropped file in the editor (PG-09.1): checks it, hands it to the editor page
// for its diagram id and goes there. An SQL file is read into a new diagram first, and what the
// core skipped shows in a toast. A file that cannot be opened says why in a toast.
import { goto } from "$app/navigation";
import { resolve } from "$app/paths";

import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { messages } from "#lib/i18n/en.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { OpenedFile } from "#lib/storage/file-storage.ts";

import { checkOpenedFile, type OpenedFileHandOff } from "./opened-files.ts";
import { readSqlFile, type ReadSqlFile } from "./sql-file.ts";

/** How many of the core's open warnings the toast lists before "and N more". */
const shownWarningCount = 3;

type OpenFileOptions = {
  handOff: OpenedFileHandOff;
  /** The diagram open in the editor, if any. */
  currentDiagramId?: string;
  /** Opens the file in the current editor when it holds the same diagram. */
  openHere?: (file: OpenedFile) => Promise<void>;
  /** Starts a short-lived core session that reads an SQL file into a new diagram. */
  startSession: () => Promise<CoreSession>;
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
  if (check.diagramId === null) {
    let read: ReadSqlFile;
    try {
      read = await readSqlFile(file, options.startSession);
    } catch (error) {
      toast.error(messages.fileOpening.couldNotOpen, { description: (error as Error).message });
      return;
    }
    showOpenWarnings(read.file.name.slice(0, -".dbts.json".length), read.warnings);
    options.handOff.put(read.diagramId, read.file);
    await goto(resolve("/d/[id]", { id: read.diagramId }));
    return;
  }
  if (check.diagramId === options.currentDiagramId && options.openHere) {
    await options.openHere(file);
    return;
  }
  options.handOff.put(check.diagramId, file);
  await goto(resolve("/d/[id]", { id: check.diagramId }));
}

function showOpenWarnings(diagramName: string, warnings: string[]): void {
  if (warnings.length === 0) {
    return;
  }
  const shown = warnings.slice(0, shownWarningCount);
  const hiddenCount = warnings.length - shown.length;
  toast.warning(messages.fileOpening.openedWithWarnings(diagramName, warnings.length), {
    description: [
      ...shown,
      ...(hiddenCount > 0 ? [messages.fileOpening.moreWarnings(hiddenCount)] : []),
    ].join("\n"),
    // One warning per line.
    descriptionClass: "whitespace-pre-line",
  });
}
