// Files on "this device" for end-to-end tests of linked files (PG-09.5 to PG-09.9). The pickers
// return real handles from the browser's origin private file system, so the app can keep them in
// IndexedDB the way it keeps handles to files the user chose, write them and ask their permission.
// Paths such as "Projects/orders.dbts.json" are folders and a file under that file system's root.
import type { Page } from "@playwright/test";

/** The sessionStorage keys the faked pickers read, so a test chooses a file before a click. */
const chosenPathKeys = {
  open: "e2e.openFile",
  save: "e2e.saveFile",
  folder: "e2e.folder",
} as const;

/**
 * Pickers return real handles from the origin private file system, so links can be stored. The
 * folder window of Save as > This device (D9) answers the folder `chooseDeviceFolder` named,
 * "Projects" unless another was chosen.
 */
export async function useDeviceFiles(page: Page): Promise<void> {
  await page.addInitScript((keys) => {
    async function fileHandleAt(path: string, options: { create: boolean }) {
      const parts = path.split("/");
      const fileName = parts.pop() ?? path;
      let folder = await navigator.storage.getDirectory();
      for (const folderName of parts) {
        folder = await folder.getDirectoryHandle(folderName, { create: options.create });
      }
      return folder.getFileHandle(fileName, { create: options.create });
    }
    Object.defineProperty(window, "showOpenFilePicker", {
      configurable: true,
      value: async () => {
        const path = sessionStorage.getItem(keys.open);
        if (path === null) {
          throw new DOMException("No file chosen", "AbortError");
        }
        return [await fileHandleAt(path, { create: false })];
      },
    });
    Object.defineProperty(window, "showSaveFilePicker", {
      configurable: true,
      value: async (options: { suggestedName: string }) =>
        fileHandleAt(sessionStorage.getItem(keys.save) ?? options.suggestedName, { create: true }),
    });
    Object.defineProperty(window, "showDirectoryPicker", {
      configurable: true,
      value: async () => {
        let folder = await navigator.storage.getDirectory();
        for (const folderName of (sessionStorage.getItem(keys.folder) ?? "Projects").split("/")) {
          folder = await folder.getDirectoryHandle(folderName, { create: true });
        }
        return folder;
      },
    });
  }, chosenPathKeys);
}

/** Writes a file on the device; the page must be on the app's origin. */
export async function putDeviceFile(page: Page, path: string, text: string): Promise<void> {
  await page.evaluate(
    async ({ path, text }) => {
      const parts = path.split("/");
      const fileName = parts.pop() ?? path;
      let folder = await navigator.storage.getDirectory();
      for (const folderName of parts) {
        folder = await folder.getDirectoryHandle(folderName, { create: true });
      }
      const handle = await folder.getFileHandle(fileName, { create: true });
      const stream = await handle.createWritable();
      await stream.write(text);
      await stream.close();
    },
    { path, text },
  );
}

/** The text of a file on the device; null when it is missing. */
export async function readDeviceFile(page: Page, path: string): Promise<string | null> {
  return page.evaluate(async (path) => {
    const parts = path.split("/");
    const fileName = parts.pop() ?? path;
    try {
      let folder = await navigator.storage.getDirectory();
      for (const folderName of parts) {
        folder = await folder.getDirectoryHandle(folderName);
      }
      const handle = await folder.getFileHandle(fileName);
      return await (await handle.getFile()).text();
    } catch {
      return null;
    }
  }, path);
}

/**
 * Deletes a file on the device, as if it was moved or deleted outside the app. The origin private
 * file system creates a removed file again when a handle to it is written, while a file deleted
 * from disk fails with NotFoundError, so writes to the file name fail that way until the page loads
 * again.
 */
export async function deleteDeviceFile(page: Page, path: string): Promise<void> {
  await page.evaluate(async (path) => {
    const parts = path.split("/");
    const fileName = parts.pop() ?? path;
    let folder = await navigator.storage.getDirectory();
    for (const folderName of parts) {
      folder = await folder.getDirectoryHandle(folderName);
    }
    await folder.removeEntry(fileName);
    const prototype = FileSystemFileHandle.prototype;
    const createWritable = prototype.createWritable;
    Object.defineProperty(prototype, "createWritable", {
      configurable: true,
      value: function (this: FileSystemFileHandle, ...writableArguments: unknown[]) {
        if (this.name === fileName) {
          return Promise.reject(new DOMException("The file was deleted.", "NotFoundError"));
        }
        return (createWritable as (...callArguments: unknown[]) => Promise<unknown>).apply(
          this,
          writableArguments,
        );
      },
    });
  }, path);
}

/** The file the next open or save picker returns. */
export async function chooseDeviceFile(
  page: Page,
  kind: "open" | "save",
  path: string,
): Promise<void> {
  await page.evaluate(({ key, path }) => sessionStorage.setItem(key, path), {
    key: chosenPathKeys[kind],
    path,
  });
}

/** The folder the next Save as > This device folder window answers (D9). */
export async function chooseDeviceFolder(page: Page, folderPath: string): Promise<void> {
  await page.evaluate(({ key, folderPath }) => sessionStorage.setItem(key, folderPath), {
    key: chosenPathKeys.folder,
    folderPath,
  });
}

/** Permission requests are refused until the page loads again, as when the user clicks Block. */
export async function refuseFilePermission(page: Page): Promise<void> {
  await page.evaluate(() => {
    const prototype = FileSystemHandle.prototype as unknown as Record<string, unknown>;
    Object.defineProperty(prototype, "queryPermission", {
      configurable: true,
      value: async () => "prompt",
    });
    Object.defineProperty(prototype, "requestPermission", {
      configurable: true,
      value: async () => "denied",
    });
  });
}

/**
 * As after a reload in Chrome (PG-17.3): every page load starts with write permission not granted,
 * so queryPermission answers "prompt" until requestPermission is called, which grants it for the
 * rest of that page load. Call it before the first page load.
 */
export async function askFilePermissionAgain(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const prototype = FileSystemHandle.prototype as unknown as Record<string, unknown>;
    const requests: string[] = [];
    Object.assign(window, { filePermissionRequests: requests });
    Object.defineProperty(prototype, "queryPermission", {
      configurable: true,
      value: async () => (requests.length > 0 ? "granted" : "prompt"),
    });
    Object.defineProperty(prototype, "requestPermission", {
      configurable: true,
      value: async function (this: FileSystemHandle) {
        requests.push(this.name);
        return "granted";
      },
    });
  });
}

/** How often this page load requested file permission (with `askFilePermissionAgain`). */
export async function filePermissionRequestCount(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      (window as unknown as { filePermissionRequests?: string[] }).filePermissionRequests?.length ??
      0,
  );
}
