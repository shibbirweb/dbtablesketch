// The design preview's export source: the preview writes a JSON snapshot of the scope itself, and
// the core that has its code writes DBML (CM-10.1); the data dictionary is written as the editor does
// (EX-09), and every other format says it comes with the editor (D4, D14).
import type { ExportSource } from "#lib/features/canvas-ui/export-dialog/export-source.ts";
import { exportDataDictionary } from "#lib/features/docs/download-data-dictionary.ts";
import { downloadFile } from "#lib/features/import-export/download-file.ts";
import { pageWrittenFormats } from "#lib/features/import-export/editor-written-formats.ts";
import { editorMessages } from "#lib/i18n/editor-messages.ts";

import type { PreviewCodeSource } from "./preview-code-source.ts";
import type { PreviewDiagram } from "./preview-diagram.svelte.ts";
import { dialectNames } from "./preview-dialects.ts";
import { documentFromSample } from "./preview-document.ts";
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
      if (pageWrittenFormats.includes(format.id)) {
        const copy = diagram.copyDiagram();
        await exportDataDictionary(
          documentFromSample(copy, { ...copy.settings, id: "design-preview" }),
          scope.scope === "diagram"
            ? "all"
            : contentsInScope(contents(), scope).tables.map(({ id }) => id),
          fileName,
        );
      } else if (format.id === "dbml") {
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
