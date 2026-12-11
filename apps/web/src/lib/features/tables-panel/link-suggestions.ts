// The design preview's "Link to <table>.<column>?" suggestion under a column in the Tables list
// (RL-01.3) comes from the core's `id_column_without_relationship` warning, whose
// `suggested_link` names the target (D4). The map is built once per issues change and reads no
// table details, since a large diagram can have hundreds of such warnings (P2).
import type { Id, Issue, SuggestedLink } from "@dbtablesketch/core-protocol";

const unlinkedIdColumnCode = "id_column_without_relationship";

/** Each unlinked `<name>_id` column's suggested target, by the column's id. */
export function suggestedLinksByColumn(warnings: readonly Issue[]): ReadonlyMap<Id, SuggestedLink> {
  const suggestedLinks = new Map<Id, SuggestedLink>();
  for (const warning of warnings) {
    const columnId = warning.object_ids[1];
    if (warning.code === unlinkedIdColumnCode && warning.suggested_link && columnId) {
      suggestedLinks.set(columnId, warning.suggested_link);
    }
  }
  return suggestedLinks;
}
