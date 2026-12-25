// The data dictionary of a document that no docs page has described yet: the export dialog's (EX-09).
import type { Diagram, Id } from "@dbtablesketch/core-protocol";

import { describeDocsInTasks } from "../docs-description.ts";
import { nextTask } from "#lib/state/next-task.ts";
import { writeDataDictionaryFile } from "./data-dictionary-file.ts";
import { documentInScope } from "./document-in-scope.ts";
import type { WrittenDataDictionary } from "./write-data-dictionary.ts";

export { writeDataDictionaryFile };

/** Reading the document, describing it and handing it over are a task each (CR-02.2's rule). */
export async function writeDocumentDataDictionary(
  document: Diagram,
  tableIds: readonly Id[] | "all",
): Promise<WrittenDataDictionary> {
  await nextTask();
  const description = await describeDocsInTasks(
    tableIds === "all" ? document : documentInScope(document, tableIds),
  );
  await nextTask();
  return writeDataDictionaryFile(description);
}
