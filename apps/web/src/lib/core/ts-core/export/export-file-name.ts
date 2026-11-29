// Export file names: the diagram's file name (made safe the way saved files are), with the
// export format's extension in place of `.dbts.json`.
import { diagramFileName, fileExtension } from "@dbtablesketch/file-format";

export function exportFileName(diagramName: string, extension: string): string {
  return `${diagramFileName(diagramName).slice(0, -fileExtension.length)}${extension}`;
}
