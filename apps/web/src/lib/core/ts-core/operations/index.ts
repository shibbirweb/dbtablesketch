// The operation registry: one handler per supported operation. A new operation is a new handler
// in its group's file, never a branch in a growing switch (AGENTS.md, Architecture).
import { bulkOperations } from "./bulk-operations";
import { columnOperations } from "./column-operations";
import { diagramOperations } from "./diagram-operations";
import { documentOperations } from "./document-operations";
import { groupOperations } from "./group-operations";
import { indexOperations } from "./index-operations";
import { layoutOperations } from "./layout-operations";
import { noteOperations } from "./note-operations";
import type { OperationHandlers } from "./operation-context";
import { pasteOperations } from "./paste-operations";
import { recordsOperations } from "./records-operations";
import { relationshipOperations } from "./relationship-operations";
import { schemaOperations } from "./schema-operations";
import { tableOperations } from "./table-operations";

export const operationHandlers: OperationHandlers = {
  ...diagramOperations,
  ...documentOperations,
  ...schemaOperations,
  ...tableOperations,
  ...columnOperations,
  ...indexOperations,
  ...relationshipOperations,
  ...groupOperations,
  ...noteOperations,
  ...recordsOperations,
  ...layoutOperations,
  ...bulkOperations,
  ...pasteOperations,
};

export { ChangeTracker, type OperationContext } from "./operation-context";
