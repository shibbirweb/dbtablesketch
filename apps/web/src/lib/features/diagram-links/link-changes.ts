// The text of a link with changes (PG-04.3): `{ "ops": [...] }`, a list of the core's operations
// with ids the link's writer chose. Only its shape is checked here; the core checks each change.
import type { Operation } from "@dbtablesketch/core-protocol";

import { CoreRequestError } from "#lib/core";
import { diagramLinkMessages } from "#lib/i18n/diagram-link-messages.ts";

/** The import limit (IM-06.2), which the core cannot check, since it gets the changes read. */
const largestTextBytes = 10 * 1024 * 1024;

/** Far deeper than any change goes; the core drops a message nested over its own limit. */
const deepestNesting = 64;

export type LinkChanges = { ok: true; operations: Operation[] } | { ok: false; message: string };

function isNestedDeeperThan(value: unknown, levels: number): boolean {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  return (
    levels === 0 || Object.values(value).some((inner) => isNestedDeeperThan(inner, levels - 1))
  );
}

const hasName = (operation: unknown): boolean =>
  typeof (operation as { op?: unknown } | null)?.op === "string";

/** The link's operations, or what is wrong with the text in words. */
export function readLinkChanges(text: string): LinkChanges {
  const { changes } = diagramLinkMessages;
  if (new TextEncoder().encode(text).byteLength > largestTextBytes) {
    return { ok: false, message: changes.tooLarge };
  }
  let content: unknown;
  try {
    content = JSON.parse(text);
  } catch (error) {
    return { ok: false, message: changes.notJson((error as Error).message) };
  }
  const operations = (content as { ops?: unknown } | null)?.ops;
  const isOnlyOps = Array.isArray(operations) && Object.keys(content as object).length === 1;
  if (!isOnlyOps || operations.length === 0) {
    return { ok: false, message: changes.wrongShape };
  }
  const unnamedIndex = operations.findIndex((operation) => !hasName(operation));
  if (unnamedIndex !== -1) {
    return { ok: false, message: changes.failed(unnamedIndex + 1, changes.noName) };
  }
  if (isNestedDeeperThan(operations, deepestNesting)) {
    return { ok: false, message: changes.tooDeep };
  }
  return { ok: true, operations: operations as Operation[] };
}

/** Why the core made none of the changes: the failing one by its place from 1, and the reason. */
export function changesProblem(error: unknown): string | null {
  if (!(error instanceof CoreRequestError) || typeof error.details.op_index !== "number") {
    return null;
  }
  return diagramLinkMessages.changes.failed(error.details.op_index + 1, error.message);
}
