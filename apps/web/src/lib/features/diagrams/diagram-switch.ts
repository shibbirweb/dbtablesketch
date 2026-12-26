// Going from one diagram to another without the list between (NV-08): what File > Switch diagram
// and the command palette's Diagrams group show, given by each editor. Opening one only navigates,
// so leaving the open diagram saves or asks as every other way out of the editor does (NV-08.3).
import { messages } from "#lib/i18n/en.ts";
import type { DiagramSummary } from "#lib/storage/storage-adapter.ts";

import { describeSavedTime } from "./saved-time.ts";

/** A diagram to switch to; `detail` is its dialect and when it was saved, if that is known. */
export type OtherDiagram = { id: string; name: string; detail: string };

export type DiagramSwitch = {
  /** Every diagram here but the open one, the newest edited first. */
  readOthers(): Promise<OtherDiagram[]>;
  open(diagramId: string): void;
  /** Goes to the diagram list. */
  openList(): void;
};

/** The saved diagrams without the open one, in the order the storage lists them. */
export function otherDiagrams(
  summaries: DiagramSummary[],
  openDiagramId: string,
  now: Date,
): OtherDiagram[] {
  return summaries
    .filter((summary) => summary.id !== openDiagramId)
    .map(({ id, name, dialect, savedAt }) => ({
      id,
      name: name.trim() || messages.newDiagramDialog.defaultName,
      // Tells two diagrams with the same name apart.
      detail: `${messages.dialectNames[dialect]} · ${describeSavedTime(savedAt, now)}`,
    }));
}
