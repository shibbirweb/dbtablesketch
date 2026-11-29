// Runs a heavy command (Playwright, a full Rust test run) only when no other worktree on this
// machine is running one, so parallel sessions never load the laptop at the same time
// (AGENTS.md, Parallel work). The lock lives in git's common folder, which every worktree
// shares; a lock left by a process that has ended is cleared.
//
//     bun scripts/run-exclusive.ts <command> [arguments...]
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

export type LockOwner = { processId: number; folder: string; command: string; startedAt: string };

/** Whether a process is still running. */
export function isProcessRunning(processId: number): boolean {
  try {
    process.kill(processId, 0);
    return true;
  } catch {
    return false;
  }
}

function readLockOwner(lockFolder: string): LockOwner | null {
  try {
    return JSON.parse(readFileSync(join(lockFolder, "owner.json"), "utf8")) as LockOwner;
  } catch {
    return null;
  }
}

/** Takes the lock if it is free or its owner has ended; returns the current owner otherwise. */
export function tryTakeLock(lockFolder: string, owner: LockOwner): LockOwner | null {
  try {
    mkdirSync(lockFolder);
  } catch {
    const current = readLockOwner(lockFolder);
    if (current && isProcessRunning(current.processId)) {
      return current;
    }
    rmSync(lockFolder, { recursive: true, force: true });
    return tryTakeLock(lockFolder, owner);
  }
  writeFileSync(join(lockFolder, "owner.json"), JSON.stringify(owner));
  return null;
}

if (import.meta.main) {
  const [command, ...commandArguments] = process.argv.slice(2);
  if (!command) {
    console.error("Usage: bun scripts/run-exclusive.ts <command> [arguments...]");
    process.exit(2);
  }
  const commonFolder = spawnSync("git", ["rev-parse", "--git-common-dir"], {
    encoding: "utf8",
  }).stdout.trim();
  const lockFolder = join(resolve(commonFolder), "dbtablesketch-heavy-run.lock");
  const owner: LockOwner = {
    processId: process.pid,
    folder: process.cwd(),
    command: [command, ...commandArguments].join(" "),
    startedAt: new Date().toISOString(),
  };
  let lastNotice = 0;
  for (;;) {
    const current = tryTakeLock(lockFolder, owner);
    if (current === null) {
      break;
    }
    if (Date.now() - lastNotice > 30_000) {
      console.log(
        `Waiting: "${current.command}" is running in ${current.folder} (since ${current.startedAt}).`,
      );
      lastNotice = Date.now();
    }
    await Bun.sleep(5_000);
  }
  const release = () => rmSync(lockFolder, { recursive: true, force: true });
  const child = spawn(command, commandArguments, { stdio: "inherit" });
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => {
      child.kill(signal);
    });
  }
  child.on("exit", (code) => {
    release();
    process.exit(code ?? 1);
  });
}
