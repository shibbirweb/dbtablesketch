// The preview's folder window (D9 of the saving plan): the folder's name and whether a file is in it.
import { describe, expect, test } from "vitest";

import { choosePreviewFolder, type ShowDirectoryPicker } from "./preview-folder.ts";

function fakeFolderWindow(folderName: string, existingFileNames: string[]): ShowDirectoryPicker {
  return async () => ({
    name: folderName,
    getFileHandle: async (fileName: string) => {
      if (!existingFileNames.includes(fileName)) {
        throw new DOMException("", "NotFoundError");
      }
      return { name: fileName, kind: "file" };
    },
  });
}

describe("preview folder", () => {
  test("the preview's folder window gives the folder's name and finds files already in it", async () => {
    const folder = await choosePreviewFolder(fakeFolderWindow("Projects", ["orders.dbts.json"]));
    expect(folder?.name).toBe("Projects");
    expect(await folder?.hasFile("orders.dbts.json")).toBe(true);
    expect(await folder?.hasFile("shop.dbts.json")).toBe(false);
  });

  test("a cancelled folder window, or a browser without one, chooses no folder", async () => {
    const cancelled: ShowDirectoryPicker = async () => {
      throw new DOMException("", "AbortError");
    };
    expect(await choosePreviewFolder(cancelled)).toBeNull();
    expect(await choosePreviewFolder(undefined)).toBeNull();
  });
});
