// FileStorage (09-core-interface.md, Persistence; PG-09, PG-11): open files from the computer,
// choose the folder Save as > This device writes into, and download. Where the browser has the
// File System Access API (Chrome, Edge), opening keeps a handle to the file and Save as can link a
// file in a chosen folder (D9 of the saving plan); elsewhere (Firefox, Safari) Open reads the file
// and Save as offers Download. The picker and download functions come in through
// `FileSystemAccess`, so tests use fakes and the browser's own API is the default.
import { fileMimeType } from "@dbtablesketch/file-format/format";

import { stampOf, type FileLink, type FileStamp } from "./file-links.ts";
import { importedFileExtensions } from "./imported-files.ts";

/** A file the user opened, with the handle to write back to where the browser gives one. */
export type OpenedFile = {
  name: string;
  bytes: ArrayBuffer;
  handle: FileSystemFileHandle | null;
  /** The file's stamp when it was read (PG-09.7); null when the file gave none. */
  stamp: FileStamp | null;
};

/** Why a linked file was not written (PG-09.6). */
export type LinkedFileProblem = "permission_denied" | "file_missing" | "write_failed";

type PickerType = { description: string; accept: Record<string, string[]> };

/** The parts of the File System Access API we use (Chromium only, so not in TypeScript's DOM types). */
export type FileSystemAccess = {
  showOpenFilePicker?: (options: {
    types: PickerType[];
    excludeAcceptAllOption?: boolean;
    multiple?: boolean;
  }) => Promise<FileSystemFileHandle[]>;
  showSaveFilePicker?: (options: {
    suggestedName: string;
    types: PickerType[];
  }) => Promise<FileSystemFileHandle>;
  /** The folder window Save as > This device opens (D9 of the saving plan). */
  showDirectoryPicker?: (options: {
    id: string;
    mode: "readwrite";
  }) => Promise<FileSystemDirectoryHandle>;
  /** Fallback for opening: a file input. Resolves with null when the user cancels. */
  chooseFileWithInput: (accept: string) => Promise<File | null>;
  /** Fallback for saving: downloads the bytes under the name. */
  download: (bytes: ArrayBuffer, fileName: string) => void;
};

/** The extensions Open accepts (PG-09.1). */
export const openableExtensions = [".dbts.json", ".json", ...importedFileExtensions] as const;

const openPickerTypes: PickerType[] = [
  {
    description: "Diagrams, SQL, DBML and schema.rb",
    accept: { "application/json": [".json"], "text/plain": [...importedFileExtensions] },
  },
];

/** Whether Open accepts a file with this name (any letter case). */
export function isOpenableFileName(fileName: string): boolean {
  const lowerCaseName = fileName.toLowerCase();
  return openableExtensions.some((extension) => lowerCaseName.endsWith(extension));
}

/** Whether the user closed a picker without choosing (the browser reports an AbortError). */
export function isPickerCancelled(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

export class FileStorage {
  readonly #access: FileSystemAccess;

  constructor(access: FileSystemAccess = browserFileSystemAccess()) {
    this.#access = access;
  }

  /** Whether the browser can write files on disk (the File System Access API, D8). */
  get canWriteFiles(): boolean {
    return this.#access.showSaveFilePicker !== undefined;
  }

  /** Whether Save as can offer This device: the browser has a folder window (D9). */
  get canChooseFolders(): boolean {
    return this.#access.showDirectoryPicker !== undefined;
  }

  /** Asks for a file to open; null when the user cancels. */
  async chooseFile(): Promise<OpenedFile | null> {
    if (this.#access.showOpenFilePicker) {
      try {
        const [handle] = await this.#access.showOpenFilePicker({
          types: openPickerTypes,
          multiple: false,
        });
        return handle ? await openedFileFromHandle(handle) : null;
      } catch (error) {
        if (isPickerCancelled(error)) {
          return null;
        }
        throw error;
      }
    }
    const file = await this.#access.chooseFileWithInput(openableExtensions.join(","));
    return file ? await openedFileFromFile(file, null) : null;
  }

  /**
   * Asks for the folder Save as > This device writes into, with read and write permission (D9);
   * null when the user cancels or the browser has no folder window.
   */
  async chooseFolder(): Promise<FileSystemDirectoryHandle | null> {
    if (!this.#access.showDirectoryPicker) {
      return null;
    }
    try {
      return await this.#access.showDirectoryPicker({
        id: "dbtablesketch-save",
        mode: "readwrite",
      });
    } catch (error) {
      if (isPickerCancelled(error)) {
        return null;
      }
      throw error;
    }
  }

  /** Downloads the bytes as a file with this name (Save as > Download, D4). */
  download(bytes: ArrayBuffer, fileName: string): void {
    this.#access.download(bytes, fileName);
  }
}

/** Whether the folder already holds a file with this name, so Save as asks to Replace it (D9). */
export async function hasFileNamed(
  folder: FileSystemDirectoryHandle,
  fileName: string,
): Promise<boolean> {
  try {
    await folder.getFileHandle(fileName);
    return true;
  } catch (error) {
    if (error instanceof DOMException && error.name === "NotFoundError") {
      return false;
    }
    throw error;
  }
}

/** Reads a dropped or chosen file; `handle` is kept so Save can write back to it (PG-09.5). */
export async function openedFileFromFile(
  file: File,
  handle: FileSystemFileHandle | null,
): Promise<OpenedFile> {
  return { name: file.name, bytes: await file.arrayBuffer(), handle, stamp: stampOf(file) };
}

async function openedFileFromHandle(handle: FileSystemFileHandle): Promise<OpenedFile> {
  return openedFileFromFile(await handle.getFile(), handle);
}

type PermissionHandle = FileSystemHandle & {
  queryPermission?: (descriptor: { mode: "read" | "readwrite" }) => Promise<PermissionState>;
  requestPermission?: (descriptor: { mode: "readwrite" }) => Promise<PermissionState>;
};

/** Queries the write permission, then asks for it when it is not granted yet. */
async function queryOrRequestWritePermission(permissionHandle: PermissionHandle): Promise<boolean> {
  if (!permissionHandle.queryPermission || !permissionHandle.requestPermission) {
    return true;
  }
  if ((await permissionHandle.queryPermission({ mode: "readwrite" })) === "granted") {
    return true;
  }
  return (await permissionHandle.requestPermission({ mode: "readwrite" })) === "granted";
}

/**
 * Asks for write permission on the link's folder, or its file when it has no folder (D9, D10).
 * Call it first in a click handler, before anything else is awaited (PG-09.9): the browser shows
 * its permission prompt only during the click.
 */
export async function askWritePermission(
  link: Pick<FileLink, "fileHandle" | "folderHandle">,
): Promise<boolean> {
  const permissionHandle = (link.folderHandle ?? link.fileHandle) as PermissionHandle;
  try {
    return await queryOrRequestWritePermission(permissionHandle);
  } catch {
    // A request outside a click or on a handle the browser dropped is refused, not thrown on.
    return false;
  }
}

/**
 * Whether the browser already lets the app write the link's folder, or its file when it has no
 * folder. It only queries and never asks (PG-17.3), so autosave can call it outside a click.
 */
export function hasWritePermission(
  link: Pick<FileLink, "fileHandle" | "folderHandle">,
): Promise<boolean> {
  return hasPermission(link, "readwrite");
}

/** Whether the browser lets the app read the linked file without asking the user. */
export function hasReadPermission(
  link: Pick<FileLink, "fileHandle" | "folderHandle">,
): Promise<boolean> {
  return hasPermission(link, "read");
}

async function hasPermission(
  link: Pick<FileLink, "fileHandle" | "folderHandle">,
  mode: "read" | "readwrite",
): Promise<boolean> {
  const permissionHandle = (link.folderHandle ?? link.fileHandle) as PermissionHandle;
  if (!permissionHandle.queryPermission) {
    return true;
  }
  try {
    return (await permissionHandle.queryPermission({ mode })) === "granted";
  } catch {
    return false;
  }
}

/** Writes the bytes to a linked file and returns the file's stamp after writing. */
export async function writeLinkedFile(
  fileHandle: FileSystemFileHandle,
  bytes: ArrayBuffer,
): Promise<FileStamp> {
  await writeFile(fileHandle, bytes);
  return stampOf(await fileHandle.getFile());
}

/**
 * The linked file's stamp as the browser reports it now (PG-09.7); null when the file is gone.
 * Other errors are thrown.
 */
export async function readFileStamp(fileHandle: FileSystemFileHandle): Promise<FileStamp | null> {
  try {
    return stampOf(await fileHandle.getFile());
  } catch (error) {
    if (error instanceof DOMException && error.name === "NotFoundError") {
      return null;
    }
    throw error;
  }
}

/** Reads a linked file's bytes and its stamp, for Open the file's version (PG-09.7). */
export async function readLinkedFile(
  fileHandle: FileSystemFileHandle,
): Promise<{ bytes: ArrayBuffer; stamp: FileStamp }> {
  const file = await fileHandle.getFile();
  return { bytes: await file.arrayBuffer(), stamp: stampOf(file) };
}

/** The problem an error from writing a linked file stands for. */
export function linkedFileProblemOf(error: unknown): LinkedFileProblem {
  if (error instanceof DOMException && error.name === "NotFoundError") {
    return "file_missing";
  }
  if (error instanceof DOMException && error.name === "NotAllowedError") {
    return "permission_denied";
  }
  return "write_failed";
}

async function writeFile(handle: FileSystemFileHandle, bytes: ArrayBuffer): Promise<void> {
  const stream = await handle.createWritable();
  try {
    await stream.write(bytes);
    await stream.close();
  } catch (error) {
    await stream.abort().catch(() => undefined);
    throw error;
  }
}

/** The browser's own File System Access API where it exists, with input and download fallbacks. */
export function browserFileSystemAccess(): FileSystemAccess {
  const browserWindow = globalThis as unknown as Partial<FileSystemAccess>;
  return {
    showOpenFilePicker: browserWindow.showOpenFilePicker?.bind(globalThis),
    showSaveFilePicker: browserWindow.showSaveFilePicker?.bind(globalThis),
    showDirectoryPicker: browserWindow.showDirectoryPicker?.bind(globalThis),
    chooseFileWithInput,
    download: downloadBytes,
  };
}

function chooseFileWithInput(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.addEventListener("change", () => resolve(input.files?.[0] ?? null), { once: true });
    input.addEventListener("cancel", () => resolve(null), { once: true });
    input.click();
  });
}

function downloadBytes(bytes: ArrayBuffer, fileName: string): void {
  const url = URL.createObjectURL(new Blob([bytes], { type: fileMimeType }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  // Give the browser time to start the download before the address is released.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * The files dropped on the page, with File System Access handles where the browser gives them
 * (Chrome, Edge), so a dropped `.dbts.json` file can be saved back too. Only the first file is
 * used. Must be called during the drop event: the items are gone afterwards.
 */
export function droppedFile(dataTransfer: DataTransfer): Promise<OpenedFile | null> | null {
  const item = [...dataTransfer.items].find((entry) => entry.kind === "file");
  if (!item) {
    return null;
  }
  const file = item.getAsFile();
  const handleItem = item as DataTransferItem & {
    getAsFileSystemHandle?: () => Promise<FileSystemHandle | null>;
  };
  // Both calls must start now, while the drop event is running.
  const handlePromise = handleItem.getAsFileSystemHandle?.() ?? Promise.resolve(null);
  return handlePromise
    .catch(() => null)
    .then(async (handle) => {
      if (handle && handle.kind === "file") {
        return openedFileFromHandle(handle as FileSystemFileHandle);
      }
      return file ? openedFileFromFile(file, null) : null;
    });
}
