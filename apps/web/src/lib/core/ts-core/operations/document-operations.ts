// The operation on the whole document: another document takes the open one's place, as one change
// undo takes back (Restore version, VH-04.2).
import type { Diagram } from "@dbtablesketch/core-protocol";
import { readDiagramFile } from "@dbtablesketch/file-format";

import type { ChangeRecorder } from "../change-recorder";
import { CoreFailure } from "../core-failure";
import { collectObjectIds } from "../document-lookup";
import { fileProblemFailure } from "../file-problem-failure";
import type { OperationHandlers } from "./operation-context";

function takeField<Key extends keyof Diagram>(
  document: Diagram,
  replacement: Diagram,
  key: Key,
  recorder: ChangeRecorder,
): void {
  recorder.setField(document, key, replacement[key]);
}

export const documentOperations: OperationHandlers = {
  /** Everything but the id becomes what the text holds, read and upgraded as `open` reads a file. */
  "document.replace": (operation, { document, recorder, change }) => {
    if (typeof operation.json !== "string") {
      throw new CoreFailure("invalid_op", "document.replace: json must be text");
    }
    const read = readDiagramFile(operation.json);
    if (!read.ok) {
      throw fileProblemFailure(read.problem);
    }
    if (read.readOnly) {
      throw new CoreFailure("unsupported", "This version was tagged by a newer app.");
    }
    const replacement: Diagram = { ...read.diagram, id: document.id };
    for (const id of collectObjectIds(document).keys()) {
      change.touch(id);
    }
    for (const id of collectObjectIds(replacement).keys()) {
      change.touch(id);
    }
    change.markSchemaChanged();
    for (const key of Object.keys(replacement) as (keyof Diagram)[]) {
      takeField(document, replacement, key, recorder);
    }
  },
};
