// One validation rule (06-data-model.md, Validation): it reads the document and reports issues
// with the ids of the objects involved. Rules never block editing. A new rule is a new entry in
// the registry (./index.ts), never a branch in a growing match.
import type { Diagram, Issue } from "@dbtablesketch/core-protocol";

export type ValidationRule = {
  code: string;
  severity: "error" | "warning";
  check: (document: Diagram) => Issue[];
};

/** Case-insensitive name key: databases treat most identifiers that way. */
export function nameKey(name: string): string {
  return name.trim().toLowerCase();
}
