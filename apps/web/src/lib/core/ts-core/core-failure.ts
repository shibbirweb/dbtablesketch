// A request that fails on purpose: its protocol error code, a message for people and details for
// the UI (09-core-interface.md, Message envelope). Anything else thrown becomes `internal`.
import type { ErrorCode } from "@dbtablesketch/core-protocol";

export class CoreFailure extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "CoreFailure";
  }
}
