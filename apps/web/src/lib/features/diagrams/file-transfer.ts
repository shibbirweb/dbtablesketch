// A file opened for a new window (PG-09.10): the new tab asks for it on a BroadcastChannel by a
// one-time id in its address, and this tab answers. The page memory hand-off cannot cross tabs.
// File handles survive structured cloning in Chromium, so the new tab keeps the file's link.
import { newObjectId } from "#lib/core";
import { createDiagramPlace, type DiagramPlace } from "#lib/storage/diagram-place.ts";
import type { OpenedFile } from "#lib/storage/file-storage.ts";

const channelName = "dbtablesketch-file-transfer";
export const transferSearchParameter = "transfer";
/** How long this tab keeps a file for a new tab that has not asked for it yet. */
const keepMilliseconds = 60_000;

type TransferMessage =
  { kind: "request"; transferId: string } | { kind: "file"; transferId: string; file: OpenedFile };

/** `editorAddress`, the diagram's resolved address, with the transfer id, for the new tab. */
function transferUrl(editorAddress: string, transferId: string): string {
  return `${editorAddress}?${transferSearchParameter}=${transferId}`;
}

/**
 * Keeps the file for one request (or 60 s) and opens the diagram's address with a one-time id in
 * a new tab.
 */
export function openFileInNewWindow(
  diagramId: string,
  file: OpenedFile,
  openWindow: (url: string) => void = (url) => void window.open(url, "_blank"),
  place: Pick<DiagramPlace, "diagramPath"> = createDiagramPlace("browser"),
): void {
  // Not crypto.randomUUID, which a page over plain HTTP does not have (a server on a home network).
  const transferId = newObjectId();
  const channel = new BroadcastChannel(channelName);
  const closeTimer = setTimeout(() => channel.close(), keepMilliseconds);
  channel.onmessage = (event: MessageEvent<TransferMessage>) => {
    const message = event.data;
    if (message.kind !== "request" || message.transferId !== transferId) {
      return;
    }
    const answer: TransferMessage = { kind: "file", transferId, file };
    channel.postMessage(answer);
    clearTimeout(closeTimer);
    channel.close();
  };
  openWindow(transferUrl(place.diagramPath(diagramId), transferId));
}

/** Asks the tab that opened this one for its file; null when nobody answers within the wait. */
export function receiveTransferredFile(
  transferId: string,
  waitMilliseconds = 5000,
): Promise<OpenedFile | null> {
  return new Promise((resolveFile) => {
    const channel = new BroadcastChannel(channelName);
    const finish = (file: OpenedFile | null) => {
      clearTimeout(waitTimer);
      channel.close();
      resolveFile(file);
    };
    const waitTimer = setTimeout(() => finish(null), waitMilliseconds);
    channel.onmessage = (event: MessageEvent<TransferMessage>) => {
      const message = event.data;
      if (message.kind === "file" && message.transferId === transferId) {
        finish(message.file);
      }
    };
    const request: TransferMessage = { kind: "request", transferId };
    channel.postMessage(request);
  });
}
