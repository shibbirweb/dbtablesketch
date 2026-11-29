// The validation rule registry: the core runs every rule after each change and announces the
// result as the `issues` event when it differs from the last one.
import type { Diagram, IssueList } from "@dbtablesketch/core-protocol";

import { errorRules } from "./error-rules";
import type { ValidationRule } from "./validation-rule";
import { warningRules } from "./warning-rules";

export const validationRules: ValidationRule[] = [...errorRules, ...warningRules];

export function validateDocument(document: Diagram): IssueList {
  const issues: IssueList = { errors: [], warnings: [] };
  for (const rule of validationRules) {
    const found = rule.check(document);
    (rule.severity === "error" ? issues.errors : issues.warnings).push(...found);
  }
  return issues;
}
