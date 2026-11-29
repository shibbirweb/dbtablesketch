// One conformance check: what it needs from the core, what it proves and how it runs. Checks
// whose capabilities the core does not report in `hello` are skipped, so a core can start small
// (09-core-interface.md, Session requests); CR-05 requires the TypeScript core to skip none.
import type { ErrorCode, OperationType, RequestType } from "../../src/index";
import type { ConformanceSession } from "../conformance-session";

export type ConformanceCheck = {
  name: string;
  /** Capabilities from `hello` the check needs (`apply`, `op:table.add`, `open:dbtablesketch`). */
  requires: string[];
  /** What a passing run proves, for the coverage report (CR-05.1). */
  covers: { requests?: RequestType[]; operations?: OperationType[]; errors?: ErrorCode[] };
  run: (session: ConformanceSession) => Promise<void>;
};
