// Diagram operations: name and description, and the editor settings.
import { applyFieldChanges, diagramFieldChecks, settingsFieldChecks } from "../field-checks";
import type { OperationHandlers } from "./operation-context";

export const diagramOperations: OperationHandlers = {
  "diagram.update": (operation, { document, recorder, change }) => {
    applyFieldChanges(document, operation.set, diagramFieldChecks, recorder, "diagram.update");
    change.touch(document.id);
  },
  "settings.update": (operation, { document, recorder, change }) => {
    applyFieldChanges(
      document.settings,
      operation.set,
      settingsFieldChecks,
      recorder,
      "settings.update",
    );
    change.touch(document.id);
  },
};
