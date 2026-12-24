// What can be done with the code as a whole: format it (CM-08.2), download it (CM-10.2) and copy a
// link that opens it (CM-11). The code editor's header and the command palette run these, in the
// editor and in the design preview.
import type { Dialect } from "@dbtablesketch/core-protocol";

import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import type { EditorCommand } from "#lib/commands/command-registry.ts";
import { formatCodeShortcut } from "#lib/commands/shortcuts.ts";
import { dbmlLinkOf } from "#lib/features/diagram-links/dbml-link.ts";
import { downloadBlob } from "#lib/features/import-export/download-file.ts";
import { exportFileName, findExportFormat } from "#lib/features/import-export/export-formats.ts";
import { copyText } from "#lib/features/sharing/copy-text.ts";
import { codeModeMessages } from "#lib/i18n/code-mode-messages.ts";
import { editorMessages } from "#lib/i18n/editor-messages.ts";

import type { CodeSync } from "./code-sync.svelte.ts";

const labels = codeModeMessages.actions;

/** What the page knows of the diagram whose code it is. */
export type CodeActionsPage = {
  diagramName: () => string;
  /** Empty until a diagram is open. */
  dialect: () => Dialect | "";
  isEditable: () => boolean;
  /** The app's start page, which opens links. */
  appAddress: () => string;
  /** Save to file, offered in place of a link that would be too long. */
  saveToFile: () => void;
  /**
   * Opens Snapshot link (PG-07), offered beside Save to file; null where Share has none (PG-07.6).
   */
  snapshotLink: () => (() => void) | null;
};

type ActedOnSync = Pick<CodeSync, "errorCount" | "hasEditor" | "whenSent" | "format" | "wholeText">;

export class CodeActions {
  readonly #sync: ActedOnSync;
  readonly #page: CodeActionsPage;

  constructor(sync: ActedOnSync, page: CodeActionsPage) {
    this.#sync = sync;
    this.#page = page;
  }

  /** Whether there is an editor to format in. */
  get isFormatOffered(): boolean {
    return this.#sync.hasEditor && this.#page.isEditable();
  }

  /** Why the code cannot be formatted now, null when it can. */
  get formatProblem(): string | null {
    return this.#sync.errorCount > 0 ? labels.formatNeedsNoErrors : null;
  }

  async format(): Promise<void> {
    if (!this.isFormatOffered) {
      return;
    }
    const problem = this.formatProblem ?? (await this.#sync.format());
    if (problem !== null) {
      toast(problem);
    }
  }

  /** Downloads the code as it is written, with its errors. */
  async download(): Promise<void> {
    await this.#withCode((code) => {
      const fileName = exportFileName(this.#page.diagramName(), findExportFormat("dbml")!);
      downloadBlob(fileName, new Blob([code], { type: "text/plain" }));
      const { errorCount } = this.#sync;
      if (errorCount > 0) {
        toast.warning(labels.downloadedWithErrors(fileName, errorCount));
      } else {
        toast(editorMessages.exportDialog.downloaded(fileName));
      }
    });
  }

  async copyLink(): Promise<void> {
    await this.#withCode(async (code) => {
      const dialect = this.#page.dialect();
      // A link opens nothing for a text that cannot be read (PG-04.5).
      if (this.#sync.errorCount > 0) {
        toast(labels.linkNeedsNoErrors);
        return;
      }
      if (dialect === "" || code.trim() === "") {
        toast(labels.nothingToLink);
        return;
      }
      const link = dbmlLinkOf(code, dialect, this.#page.appAddress());
      if (link === null) {
        const saveToFile = { label: labels.saveToFile, onClick: () => this.#page.saveToFile() };
        const openSnapshotLink = this.#page.snapshotLink();
        toast.error(
          labels.tooLargeForLink,
          openSnapshotLink === null
            ? { action: saveToFile }
            : {
                // The toast's second button.
                cancel: saveToFile,
                action: { label: labels.snapshotLink, onClick: () => openSnapshotLink() },
              },
        );
        return;
      }
      await copyText(link, labels.link);
    });
  }

  /** Gives the code with everything typed so far, or says why it cannot be read. */
  async #withCode(use: (code: string) => void | Promise<void>): Promise<void> {
    try {
      await this.#sync.whenSent();
      await use(await this.#sync.wholeText());
    } catch (error) {
      toast.error((error as Error).message);
    }
  }
}

/** The commands of the code for the command palette and the keyboard. */
export function createCodeCommands(actions: CodeActions): EditorCommand[] {
  return [
    {
      id: "code.format",
      label: labels.format,
      // In the editor itself the key is the editor's own.
      shortcut: formatCodeShortcut,
      isAvailable: () => actions.isFormatOffered && actions.formatProblem === null,
      unavailableReason: () => (actions.isFormatOffered ? actions.formatProblem : null),
      run: () => void actions.format(),
    },
    { id: "code.copyLink", label: labels.copyLink, run: () => void actions.copyLink() },
  ];
}
