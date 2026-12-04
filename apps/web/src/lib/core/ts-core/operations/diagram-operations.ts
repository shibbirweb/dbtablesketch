// Diagram operations: name and description, the editor settings and the dialect.
import { CoreFailure } from "../core-failure";
import { changeDialect } from "../dialect-conversion/change-dialect";
import {
  applyFieldChanges,
  diagramFieldChecks,
  isDialect,
  settingsFieldChecks,
} from "../field-checks";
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
  /** Converts types, defaults and enums to the dialect and reports inexact types (DB-14). */
  "dialect.change": (operation, context) => {
    if (!isDialect(operation.dialect)) {
      throw new CoreFailure(
        "invalid_op",
        `dialect.change: unknown dialect ${String(operation.dialect)}`,
      );
    }
    context.change.dialectChange = changeDialect(context, operation.dialect);
  },
};
