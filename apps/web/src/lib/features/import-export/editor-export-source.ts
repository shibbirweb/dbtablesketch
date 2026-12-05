// The real editor's export source (EX-01, D16 of the core-handoff plan): the editor's own core
// session writes SQL in the diagram's dialect, JSON and DBML for the chosen scope.
import type {
  ExportFormat as CoreExportFormat,
  Dialect,
  Scope,
} from "@dbtablesketch/core-protocol";

import type {
  ExportScopeChoice,
  ExportSource,
} from "#lib/features/canvas-ui/export-dialog/export-source.ts";
import { messages } from "#lib/i18n/en.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";

import { downloadFile } from "./download-file.ts";
import type { ExportFormat } from "./export-formats.ts";

/** The diagram dialects each SQL format can be written from. */
const sqlFormatDialects: Record<string, Dialect[]> = {
  mysql: ["mysql"],
  mariadb: ["mysql"],
  postgresql: ["postgresql"],
};

/** The core's format for a registry format on this diagram, or null when it cannot write it. */
function coreFormatFor(format: ExportFormat, dialect: Dialect | ""): CoreExportFormat | null {
  if (format.category === "sql") {
    return dialect !== "" && sqlFormatDialects[format.id]?.includes(dialect) ? "sql" : null;
  }
  if (format.id === "json" || format.id === "dbml") {
    return format.id;
  }
  return null;
}

function coreScopeFor(choice: ExportScopeChoice): Scope {
  if (choice.scope === "selection") {
    return { ids: choice.selectedTableIds };
  }
  if (choice.scope === "group" && choice.groupId) {
    // The core takes a group's tables and notes with it, as copying does (ts-core/clipboard.ts).
    return { ids: [choice.groupId] };
  }
  return "all";
}

export function createEditorExportSource(session: CoreSession): ExportSource {
  const labels = messages.exportDialog;
  return {
    canWrite: (format) => coreFormatFor(format, session.dialect) !== null,
    downloadNote: (format, formatLabel) => {
      if (coreFormatFor(format, session.dialect) !== null) {
        return labels.editorNote;
      }
      if (format.category === "sql" && session.dialect !== "") {
        return labels.otherDialect(formatLabel, messages.dialectNames[session.dialect]);
      }
      return labels.notInEditorYet(formatLabel);
    },
    // Image sizes come with image export (part 8c of the core-handoff plan).
    imageSize: () => null,
    write: async ({ format, fileName, scope, options }) => {
      const coreFormat = coreFormatFor(format, session.dialect);
      if (!coreFormat) {
        throw new Error(labels.notInEditorYet(format.id));
      }
      const coreOptions =
        coreFormat === "sql"
          ? {
              include_comments: options.includeComments,
              include_drop_statements: options.includeDropStatements,
              ...(format.hasTransactionalDdl
                ? { wrap_in_transaction: options.wrapInTransaction }
                : {}),
            }
          : {};
      const file = await session.exportFile(coreFormat, coreScopeFor(scope), coreOptions);
      downloadFile(fileName, file.bytes, file.mime);
    },
  };
}
