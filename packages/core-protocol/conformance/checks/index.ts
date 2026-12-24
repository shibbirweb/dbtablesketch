// Every conformance check, by area (09-core-interface.md, Conformance tests). A new area is a new
// file here; the harness runs them all.
import { catalogChecks } from "./catalog-checks";
import { clipboardChecks } from "./clipboard-checks";
import type { ConformanceCheck } from "./conformance-check";
import { dialectChecks } from "./dialect-checks";
import { diffChecks } from "./diff-checks";
import { documentChecks } from "./document-checks";
import { editingChecks } from "./editing-checks";
import { envelopeChecks } from "./envelope-checks";
import { importExportChecks } from "./import-export-checks";
import { layoutChecks } from "./layout-checks";
import { operationChecks } from "./operation-checks";
import { patchChecks } from "./patch-checks";
import { readOnlyChecks } from "./read-only-checks";
import { sessionChecks } from "./session-checks";
import { sqlFormatChecks } from "./sql-format-checks";
import { validationChecks } from "./validation-checks";
import { viewingChecks } from "./viewing-checks";

export const conformanceChecks: ConformanceCheck[] = [
  ...envelopeChecks,
  ...sessionChecks,
  ...editingChecks,
  ...operationChecks,
  ...dialectChecks,
  ...documentChecks,
  ...viewingChecks,
  ...layoutChecks,
  ...validationChecks,
  ...catalogChecks,
  ...clipboardChecks,
  ...diffChecks,
  ...sqlFormatChecks,
  ...patchChecks,
  ...importExportChecks,
  ...readOnlyChecks,
];

export type { ConformanceCheck } from "./conformance-check";
