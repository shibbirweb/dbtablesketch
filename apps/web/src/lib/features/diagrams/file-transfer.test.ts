// A file opened for a new window travels to the new tab on a BroadcastChannel (PG-09.10).
import { describe, expect, test, vi } from "vitest";

import type { OpenedFile } from "#lib/storage/file-storage.ts";

// SvelteKit's paths module is not in the unit test build; the editor address has no base path.
vi.mock("$app/paths", () => ({
  resolve: (route: string, parameters: { id: string }) => route.replace("[id]", parameters.id),
}));

import {
  openFileInNewWindow,
  receiveTransferredFile,
  transferSearchParameter,
} from "./file-transfer.ts";

const shopFile: OpenedFile = {
  name: "shop.dbts.json",
  bytes: new TextEncoder().encode("{}").buffer as ArrayBuffer,
  handle: null,
  stamp: { lastModified: 1_700_000_000_000, size: 2 },
};

/** The transfer id in an address the new tab would open. */
function transferIdOf(url: string): string {
  const transferId = new URL(url, "http://localhost").searchParams.get(transferSearchParameter);
  if (!transferId) {
    throw new Error(`No transfer id in ${url}`);
  }
  return transferId;
}

describe("file transfer", () => {
  test("PG-09.10 a file sent to a new window reaches the tab that asks for it once", async () => {
    const openedUrls: string[] = [];
    openFileInNewWindow("diagram-1", shopFile, (url) => openedUrls.push(url));

    expect(openedUrls).toEqual([expect.stringContaining("/d/diagram-1?")]);
    const transferId = transferIdOf(openedUrls.join(""));

    const received = await receiveTransferredFile(transferId);
    expect(received?.name).toBe("shop.dbts.json");
    expect(received?.stamp).toEqual(shopFile.stamp);
    expect(new TextDecoder().decode(received?.bytes)).toBe("{}");

    // Answered once: a second request for the same id finds nobody.
    expect(await receiveTransferredFile(transferId, 200)).toBeNull();
  });

  test("PG-09.10 a page over plain HTTP, without crypto.randomUUID, sends the file too", async () => {
    vi.stubGlobal("crypto", { getRandomValues: crypto.getRandomValues.bind(crypto) });
    try {
      expect(crypto.randomUUID).toBeUndefined();
      const openedUrls: string[] = [];
      openFileInNewWindow("diagram-1", shopFile, (url) => openedUrls.push(url));
      const received = await receiveTransferredFile(transferIdOf(openedUrls.join("")));
      expect(received?.name).toBe("shop.dbts.json");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  test("PG-09.10 nobody answering gives null after the wait", async () => {
    expect(await receiveTransferredFile("unknown-transfer", 100)).toBeNull();
  });
});
