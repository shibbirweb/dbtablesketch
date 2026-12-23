// Small changes the storage makes to a saved document without opening it in the core. Saved
// files keep the stable key order of the file format (06-data-model.md, File format), and
// JSON.parse keeps that order, so writing the parsed document back with 2-space indentation and
// a final newline gives the bytes the file format's writer would give, with every field kept.
import { StorageError } from "./storage-adapter.ts";

/** The document with a new top-level `name`, everything else unchanged. */
export function renameDiagramDocument(bytes: ArrayBuffer, diagramName: string): ArrayBuffer {
  let document: unknown;
  try {
    document = JSON.parse(new TextDecoder().decode(bytes));
  } catch (error) {
    throw new StorageError("failed", "The saved diagram is not valid JSON.", { cause: error });
  }
  if (document === null || typeof document !== "object" || Array.isArray(document)) {
    throw new StorageError("failed", "The saved diagram is not a diagram document.");
  }
  const renamed = { ...(document as Record<string, unknown>), name: diagramName };
  return documentBytes(renamed);
}

/** A parsed document in the file format's own layout: 2-space indentation and a final newline. */
export function documentBytes(document: unknown): ArrayBuffer {
  const text = `${JSON.stringify(document, null, 2)}\n`;
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}
