import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { type LockOwner, tryTakeLock } from "./run-exclusive";

const owner = (processId: number): LockOwner => ({
  processId,
  folder: "/worktrees/example",
  command: "bunx playwright test",
  startedAt: "2026-11-30T00:00:00Z",
});

describe("run-exclusive", () => {
  test("a free lock is taken, and a second taker sees the running owner", () => {
    const folder = mkdtempSync(join(tmpdir(), "run-exclusive-"));
    try {
      const lockFolder = join(folder, "lock");
      expect(tryTakeLock(lockFolder, owner(process.pid))).toBeNull();
      expect(tryTakeLock(lockFolder, owner(1))).toEqual(owner(process.pid));
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  test("a lock whose process has ended is cleared and taken", () => {
    const folder = mkdtempSync(join(tmpdir(), "run-exclusive-"));
    try {
      const lockFolder = join(folder, "lock");
      const endedProcessId = 2 ** 22 + 12345;
      expect(tryTakeLock(lockFolder, owner(endedProcessId))).toBeNull();
      expect(tryTakeLock(lockFolder, owner(process.pid))).toBeNull();
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
