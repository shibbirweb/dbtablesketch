import type { Page } from "@playwright/test";

// Save as > This device asks for a folder (D9 of the saving plan). Tests replace Chromium's folder
// window with a fake that picks `folderName` holding `existingFileNames`, or one that is cancelled,
// and count how often it opened. Shared by the saving specs that Save as to This device.

export type FakeFolder = {
  folderName: string;
  existingFileNames?: string[];
  /** The window is closed without choosing, as Cancel or Escape would. */
  isCancelled?: boolean;
};

export async function fakeFolderWindow(page: Page, folder: FakeFolder) {
  await page.addInitScript(
    ({ folderName, existingFileNames, isCancelled }) => {
      const testWindow = window as unknown as { folderWindowOpenCount: number };
      testWindow.folderWindowOpenCount = 0;
      Object.defineProperty(window, "showDirectoryPicker", {
        configurable: true,
        value: async () => {
          testWindow.folderWindowOpenCount += 1;
          if (isCancelled) {
            throw new DOMException("", "AbortError");
          }
          return {
            name: folderName,
            kind: "directory",
            getFileHandle: async (fileName: string) => {
              if (!existingFileNames.includes(fileName)) {
                throw new DOMException("", "NotFoundError");
              }
              return { name: fileName, kind: "file" };
            },
          };
        },
      });
    },
    {
      folderName: folder.folderName,
      existingFileNames: folder.existingFileNames ?? [],
      isCancelled: folder.isCancelled ?? false,
    },
  );
}

/** How often the fake folder window opened on this page. */
export async function folderWindowOpenCount(page: Page): Promise<number> {
  return page.evaluate(
    () => (window as unknown as { folderWindowOpenCount: number }).folderWindowOpenCount,
  );
}
