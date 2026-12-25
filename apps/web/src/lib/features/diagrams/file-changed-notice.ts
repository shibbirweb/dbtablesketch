// The notice that the linked file changed on disk (PG-17.4, PG-09.7): autosave left the file alone,
// or the diagram opened from the list shows this browser's copy. One notice at a time, shared by
// the editor and its design preview.
import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { messages } from "#lib/i18n/en.ts";

/** What found the changed file, and the file's path as the top bar shows it. */
export type FileChangedNotice = { foundBy: "autosave" | "opening"; fileName: string };

const noticeId = "linked-file-changed";
/** Long enough to read it and decide. */
const noticeMilliseconds = 20_000;

/** `onDecide` runs when the notice's button is clicked. */
export function showFileChangedNotice(notice: FileChangedNotice, onDecide: () => void): void {
  const labels = messages.fileChanged;
  const isFromAutosave = notice.foundBy === "autosave";
  toast.warning(labels.noticeTitle(notice.fileName), {
    id: noticeId,
    description: isFromAutosave ? labels.autosaveLeftIt : labels.openedBrowserCopy,
    duration: noticeMilliseconds,
    action: {
      label: isFromAutosave ? labels.decide : labels.openFileVersion,
      onClick: onDecide,
    },
  });
}

/** Takes the notice away: the question was answered, or the editor closed. */
export function dismissFileChangedNotice(): void {
  toast.dismiss(noticeId);
}
