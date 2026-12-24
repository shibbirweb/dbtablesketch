// Save to account (PG-03): moves a playground diagram from this browser to the signed-in user's
// diagrams on the server. The browser's copy goes only once the server has answered that it holds
// the diagram; whatever fails before that leaves everything as it was.
import { newObjectId } from "#lib/core";
import { formatBytes } from "#lib/features/shell/memory-format.ts";
import { saveToAccountMessages } from "#lib/i18n/save-to-account-messages.ts";
import { giveDocumentNewId } from "#lib/storage/diagram-document.ts";
import { StorageError } from "#lib/storage/storage-adapter.ts";
import type { AppStorage } from "#lib/storage/storage-context.ts";

import type { ServerDiagramCreator } from "./create-new-diagram.ts";
import type { DiagramStorageController } from "./diagram-storage-controller.svelte.ts";

export type AccountMove = {
  diagramId: string;
  controller: Pick<
    DiagramStorageController,
    "keepUnsavedChanges" | "stopWriting" | "resumeWriting" | "readOpenDocument"
  >;
  /** Where the playground keeps the diagram. */
  browserStorage: {
    diagrams: Pick<AppStorage["diagrams"], "remove">;
    recoveryDrafts: Pick<AppStorage["recoveryDrafts"], "remove">;
    fileLinks: Pick<AppStorage["fileLinks"], "remove">;
    versions: () => Promise<Pick<Awaited<ReturnType<AppStorage["versions"]>>, "list">>;
  };
  accountDiagrams: ServerDiagramCreator;
  isSignedIn: () => Promise<boolean>;
  /**
   * Tagged versions cannot be moved: says that they stay in this browser, and resolves with whether
   * to go on. Not asked again after signing in.
   */
  askAboutVersions: (versionCount: number) => Promise<boolean>;
  /** Whether the person comes back from signing in for this move (PG-03.1). */
  isBackFromSigningIn: boolean;
};

/**
 * What became of the copy in this browser: gone, kept for its tagged versions, or still there since
 * the browser did not remove it.
 */
export type BrowserCopy = "removed" | "kept_for_versions" | "not_removed";

export type AccountMoveOutcome =
  | {
      kind: "moved";
      /** The diagram's id on the server: its own, or a new one when that was taken. */
      diagramId: string;
      browserCopy: BrowserCopy;
    }
  /** Signed out: the unsaved changes wait in the recovery draft, so the page can be left. */
  | { kind: "sign_in" }
  | { kind: "cancelled" };

/** Runs the move; it throws the reason when it failed, and the diagram then stays as it was. */
export async function saveToAccount(move: AccountMove): Promise<AccountMoveOutcome> {
  try {
    const outcome = await runMove(move);
    if (outcome.kind === "cancelled") {
      move.controller.resumeWriting();
    }
    return outcome;
  } catch (error) {
    move.controller.resumeWriting();
    throw error;
  }
}

async function runMove(move: AccountMove): Promise<AccountMoveOutcome> {
  const { controller } = move;
  const isSignedIn = await move.isSignedIn();
  if (!isSignedIn && move.isBackFromSigningIn) {
    throw new Error(saveToAccountMessages.notSignedIn);
  }
  if (!move.isBackFromSigningIn) {
    const versionCount = await countVersions(move);
    if (versionCount > 0 && !(await move.askAboutVersions(versionCount))) {
      return { kind: "cancelled" };
    }
  }
  if (!isSignedIn) {
    await controller.keepUnsavedChanges();
    return { kind: "sign_in" };
  }
  // A browser that stores nothing can still send the open document.
  await controller.keepUnsavedChanges().catch(() => undefined);
  const storedId = await createInAccount(move, await controller.readOpenDocument());
  return {
    kind: "moved",
    diagramId: storedId,
    browserCopy: await removeFromBrowser(move),
  };
}

/** Creates the document under its own id, or under a new one when the server holds that already. */
async function createInAccount(move: AccountMove, bytes: ArrayBuffer): Promise<string> {
  try {
    await move.accountDiagrams.create(move.diagramId, bytes);
    return move.diagramId;
  } catch (error) {
    if (!(error instanceof StorageError) || error.problem !== "exists") {
      throw withSize(error, bytes);
    }
  }
  const newId = newObjectId();
  const bytesWithNewId = giveDocumentNewId(bytes, newId);
  try {
    await move.accountDiagrams.create(newId, bytesWithNewId);
  } catch (error) {
    throw withSize(error, bytesWithNewId);
  }
  return newId;
}

/** The server says that a diagram is over its limit; this adds how large the diagram is. */
function withSize(error: unknown, bytes: ArrayBuffer): unknown {
  if (error instanceof StorageError && error.serverCode === "diagram_too_large") {
    const size = formatBytes(bytes.byteLength);
    return new Error(saveToAccountMessages.tooLarge(error.message, size), { cause: error });
  }
  return error;
}

/**
 * Removes the diagram from the browser, once the server has it. With versions its saved copy stays
 * for them, and only the draft and the file link go.
 */
async function removeFromBrowser(move: AccountMove): Promise<BrowserCopy> {
  const { browserStorage, diagramId } = move;
  try {
    // A draft that was still waiting would bring the diagram back.
    await move.controller.stopWriting();
    if ((await countVersions(move)) > 0) {
      await browserStorage.recoveryDrafts.remove(diagramId);
      await browserStorage.fileLinks.remove(diagramId);
      return "kept_for_versions";
    }
    await browserStorage.diagrams.remove(diagramId);
    return "removed";
  } catch {
    return "not_removed";
  }
}

/** A diagram never saved in this browser, or a browser that stores nothing, has no versions. */
async function countVersions({ browserStorage, diagramId }: AccountMove): Promise<number> {
  try {
    return (await (await browserStorage.versions()).list(diagramId)).length;
  } catch (error) {
    if (
      error instanceof StorageError &&
      (error.problem === "not_found" || error.problem === "blocked")
    ) {
      return 0;
    }
    throw error;
  }
}
