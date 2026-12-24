// Small changes the storage makes to a saved document without opening it in the core. Saved
// files keep the stable key order of the file format (06-data-model.md, File format), and
// JSON.parse keeps that order, so writing the parsed document back with 2-space indentation and
// a final newline gives the bytes the file format's writer would give, with every field kept.
import { StorageError } from "./storage-adapter.ts";

/** The document with a new top-level `name`, everything else unchanged. */
export function renameDiagramDocument(bytes: ArrayBuffer, diagramName: string): ArrayBuffer {
  return changeDocumentFields(bytes, { name: diagramName });
}

/** The document under another `id`, everything else unchanged (PG-03.2). */
export function giveDocumentNewId(bytes: ArrayBuffer, diagramId: string): ArrayBuffer {
  return changeDocumentFields(bytes, { id: diagramId });
}

/** The document with another code mode text, everything else unchanged (CM-03.7). */
export function giveDocumentDbmlText(bytes: ArrayBuffer, dbmlText: string): ArrayBuffer {
  return changeDocumentFields(bytes, { dbml_text: dbmlText });
}

/** Puts new values in the place of the document's own top-level fields. */
function changeDocumentFields(
  bytes: ArrayBuffer,
  changedFields: Record<string, unknown>,
): ArrayBuffer {
  let document: unknown;
  try {
    document = JSON.parse(new TextDecoder().decode(bytes));
  } catch (error) {
    throw new StorageError("failed", "The saved diagram is not valid JSON.", { cause: error });
  }
  if (document === null || typeof document !== "object" || Array.isArray(document)) {
    throw new StorageError("failed", "The saved diagram is not a diagram document.");
  }
  return documentBytes({ ...(document as Record<string, unknown>), ...changedFields });
}

/** A parsed document in the file format's own layout: 2-space indentation and a final newline. */
export function documentBytes(document: unknown): ArrayBuffer {
  const text = `${JSON.stringify(document, null, 2)}\n`;
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}
