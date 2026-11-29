// Every conformance check, by area (09-core-interface.md, Conformance tests). A new area is a new
// file here; the harness runs them all.
import type { ConformanceCheck } from "./conformance-check";
import { editingChecks } from "./editing-checks";
import { envelopeChecks } from "./envelope-checks";
import { operationChecks } from "./operation-checks";
import { readOnlyChecks } from "./read-only-checks";
import { sessionChecks } from "./session-checks";

export const conformanceChecks: ConformanceCheck[] = [
  ...envelopeChecks,
  ...sessionChecks,
  ...editingChecks,
  ...operationChecks,
  ...readOnlyChecks,
];

export type { ConformanceCheck } from "./conformance-check";
