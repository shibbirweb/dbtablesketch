// The design preview's import source (D12 of the core-handoff plan): the preview keeps its
// diagram in memory with no core, so each reading starts a short-lived core session, opens the
// preview's current diagram in it (so name clashes are real, IM-03.1) and reads the input there.
// The session lives as long as its reading and closes when the reading is discarded or applied;
// applying reads the result back and makes the same change on the preview as one undo step.
import { readDiagramFile, writeDiagramFile } from "@dbtablesketch/file-format";

import type { ImportSource } from "#lib/features/canvas-ui/import-dialog/import-source.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { LayoutState } from "#lib/state/layout-state.svelte.ts";

import type { PreviewDiagram } from "./preview-diagram.svelte.ts";
import { documentFromSample } from "./preview-document.ts";
import { previewObjectsFromDocument } from "./preview-objects.ts";

/** The preview's current diagram as the bytes of a diagram file. */
export function previewDiagramBytes(diagram: PreviewDiagram): ArrayBuffer {
  const document = documentFromSample(
    {
      dialect: diagram.dialect,
      tables: diagram.tables,
      relationships: diagram.relationships,
      groups: diagram.groups,
      notes: diagram.notes,
      enums: diagram.enums,
      schemas: diagram.schemas,
    },
    { id: "design-preview", name: "Design preview" },
  );
  return new TextEncoder().encode(writeDiagramFile(document)).buffer as ArrayBuffer;
}

export function createPreviewImportSource(
  diagram: PreviewDiagram,
  startSession: () => Promise<CoreSession>,
  layout: Pick<LayoutState, "gridStep" | "areCommentsShown">,
): ImportSource {
  const sessionsByImportId = new Map<string, CoreSession>();
  return {
    parse: async (bytes, format, dialect) => {
      const session = await startSession();
      try {
        await session.open(previewDiagramBytes(diagram), "dbtablesketch");
        const reading = await session.parseImport(bytes, format, dialect);
        sessionsByImportId.set(reading.import_id, session);
        return reading;
      } catch (error) {
        session.close();
        throw error;
      }
    },
    discard: async (importId) => {
      const session = sessionsByImportId.get(importId);
      if (!session) {
        return;
      }
      sessionsByImportId.delete(importId);
      try {
        await session.discardImport(importId);
      } finally {
        session.close();
      }
    },
    apply: async (importId, onConflict) => {
      const session = sessionsByImportId.get(importId);
      if (!session) {
        throw new Error("The reading to import is no longer open; read the input again.");
      }
      try {
        // Table heights, which place the import, are the ones the preview draws.
        await session.setCommentsShown(layout.areCommentsShown);
        const applied = await session.applyImport(importId, onConflict, layout.gridStep);
        const read = readDiagramFile(await session.serialize({ markSaved: false }));
        if (!read.ok) {
          throw new Error(read.problem.message);
        }
        // The session was opened with the preview's own ids, so a preview table or group missing
        // from the result is one Override replaced.
        const { tables, groups, enums } = read.diagram.schema;
        const missingIds = (before: { id: string }[], after: { id: string }[]) => {
          const keptIds = new Set(after.map(({ id }) => id));
          return before.map(({ id }) => id).filter((id) => !keptIds.has(id));
        };
        const existingEnums = new Map(diagram.enums.map((existing) => [existing.id, existing]));
        const overriddenEnumIds = enums
          .filter(({ id, values }) => {
            const existing = existingEnums.get(id);
            const valueNames = values.map((value) => value.name);
            return existing && JSON.stringify(existing.values) !== JSON.stringify(valueNames);
          })
          .map(({ id }) => id);
        diagram.applyImport(previewObjectsFromDocument(read.diagram, applied.created_ids), {
          removedTableIds: missingIds(diagram.tables, tables),
          removedGroupIds: missingIds(diagram.groups, groups),
          overriddenEnums: previewObjectsFromDocument(read.diagram, overriddenEnumIds).enums,
        });
      } finally {
        sessionsByImportId.delete(importId);
        session.close();
      }
    },
  };
}
