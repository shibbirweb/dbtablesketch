// The operation registry: one handler per supported operation. A new operation is a new handler
// in its group's file, never a branch in a growing switch (AGENTS.md, Architecture).
import { columnOperations } from "./column-operations";
import { diagramOperations } from "./diagram-operations";
import { layoutOperations } from "./layout-operations";
import type { OperationHandlers } from "./operation-context";
import { pasteOperations } from "./paste-operations";
import { relationshipOperations } from "./relationship-operations";
import { tableOperations } from "./table-operations";

export const operationHandlers: OperationHandlers = {
  ...diagramOperations,
  ...tableOperations,
  ...columnOperations,
  ...relationshipOperations,
  ...layoutOperations,
  ...pasteOperations,
};

export { ChangeTracker, type OperationContext } from "./operation-context";
