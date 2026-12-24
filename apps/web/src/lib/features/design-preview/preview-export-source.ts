// The design preview's export source: the preview writes a JSON snapshot of the scope itself, and
// the core that has its code writes DBML (CM-10.1); every other format says it comes with the editor (D4, D14).
import type { ExportSource } from "#lib/features/canvas-ui/export-dialog/export-source.ts";
import { downloadFile } from "#lib/features/import-export/download-file.ts";
import { editorMessages } from "#lib/i18n/editor-messages.ts";

import type { PreviewCodeSource } from "./preview-code-source.ts";
import type { PreviewDiagram } from "./preview-diagram.svelte.ts";
import { dialectNames } from "./preview-dialects.ts";
import {
  contentsInScope,
  downloadTextFile,
  estimateImageSize,
  previewJson,
} from "./preview-export.ts";

export function createPreviewExportSource(
  diagram: PreviewDiagram,
  codeSource: Pick<PreviewCodeSource, "dbmlFile">,
): ExportSource {
  const labels = editorMessages.exportDialog;
  const contents = () => ({
    tables: diagram.tables,
    relationships: diagram.relationships,
    groups: diagram.groups,
    notes: diagram.notes,
  });
  return {
    prepare: () => {},
    canWrite: (format) => format.isDownloadableInPreview,
    downloadNote: (format, formatLabel) => {
      if (!format.isDownloadableInPreview) {
        return labels.comesWithEditor(formatLabel);
      }
      return format.id === "json" ? labels.jsonPreviewNote : labels.editorNote;
    },
    imageSize: (scope, scale) => estimateImageSize(contentsInScope(contents(), scope), scale),
    write: async ({ format, fileName, diagramName, scope }) => {
      if (format.id === "dbml") {
        downloadFile(fileName, await codeSource.dbmlFile(scope), "text/plain");
      } else if (format.id === "json") {
        downloadTextFile(
          fileName,
          previewJson(
            diagramName,
            dialectNames[diagram.dialect],
            contentsInScope(contents(), scope),
            diagram.enums,
          ),
          "application/json",
        );
      }
    },
  };
}
