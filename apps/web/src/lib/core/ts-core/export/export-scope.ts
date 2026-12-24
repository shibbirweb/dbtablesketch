// The export scope (EX-01.2): the whole diagram, or the chosen tables, groups and notes with the
// relationships between them; relationships to tables outside the scope are left out. The cut
// is the same one copying makes (../clipboard.ts).
import type { Diagram, Scope } from "@dbtablesketch/core-protocol";

import { buildClipboard } from "../clipboard";
import { CoreFailure } from "../core-failure";
import { isRecord } from "../field-checks";

export function scopedDocument(document: Diagram, scope: unknown): Diagram {
  if (scope === "all") {
    return document;
  }
  if (!isRecord(scope) || !Array.isArray(scope.ids)) {
    throw new CoreFailure("invalid_request", 'export needs a scope: "all" or { ids }');
  }
  const cut = buildClipboard(document, (scope as Extract<Scope, { ids: unknown }>).ids, "export");
  // The code mode text describes the whole diagram, so a part goes without it.
  return { ...document, schema: cut.schema, layout: cut.layout, dbml_text: null };
}
