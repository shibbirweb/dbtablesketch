// A fresh `dbtablesketch` server for every test (decision D2 of
// docs/plans/tasks/server-accounts/): the binary on a free port of 127.0.0.1 with a new data
// folder in the test's output folder, JSON logs on stdout and none of the runner's DBTABLESKETCH_
// settings but the test's own (`serverSettings`). The page's baseURL is the server's origin and its storage state has the first-visit
// question answered (tests/e2e/first-visit-answered.ts). The binary is DBTABLESKETCH_BINARY, or
// the debug build in target/debug, which serves apps/web/build from disk (`bun run build:server`).
import { type ChildProcess, spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

import { test as base } from "@playwright/test";

import { answeredStorageState } from "../e2e/first-visit-answered";

/** A running server, for the test that started it. */
export type RunningServer = {
  /** Where the server answers, such as `http://127.0.0.1:52411`; the page's baseURL. */
  origin: string;
  /** The data folder the server was started with, which did not exist before. */
  dataFolder: string;
};

/** How long the binary may take to open its database and listen. */
const startupTimeoutMilliseconds = 30_000;

/** The message of the binary's startup line, which names its address. */
const startupMessage = "listening";

const repositoryFolder = fileURLToPath(new URL("../../../../", import.meta.url));

/** The binary the tests start: DBTABLESKETCH_BINARY, else the workspace's debug build. */
function serverBinaryPath(): string {
  const binaryName = process.platform === "win32" ? "dbtablesketch.exe" : "dbtablesketch";
  return process.env.DBTABLESKETCH_BINARY ?? join(repositoryFolder, "target", "debug", binaryName);
}

/** A port no one listens on right now: the system picks it for a listener that closes at once. */
function findFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const listener = createServer();
    listener.once("error", reject);
    listener.listen(0, "127.0.0.1", () => {
      const address = listener.address();
      if (address === null || typeof address === "string") {
        listener.close();
        reject(new Error("the free port listener has no port"));
        return;
      }
      listener.close(() => resolve(address.port));
    });
  });
}

/**
 * The runner's environment without its DBTABLESKETCH_ settings, with JSON logs and the test's own
 * settings on top.
 */
function serverEnvironment(serverSettings: Record<string, string>): NodeJS.ProcessEnv {
  const environment = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !name.startsWith("DBTABLESKETCH_")),
  );
  return { ...environment, DBTABLESKETCH_LOG_FORMAT: "json", ...serverSettings };
}

/**
 * Starts the binary and resolves with its origin once it logs its startup line. Every line it
 * writes goes into `outputLines`, so a failure can show them. Rejects when the binary exits or
 * stays silent for 30 seconds.
 */
function startServer(
  serverProcess: ChildProcess,
  outputLines: string[],
): Promise<{ origin: string }> {
  return new Promise((resolve, reject) => {
    const failWith = (reason: string) => {
      clearTimeout(startupTimer);
      reject(new Error(`${reason}. The server's output:\n${outputLines.join("\n")}`));
    };
    const startupTimer = setTimeout(
      () => failWith(`the server did not log "${startupMessage}" within 30 seconds`),
      startupTimeoutMilliseconds,
    );
    serverProcess.once("error", (error) => failWith(`the server did not start: ${error.message}`));
    serverProcess.once("exit", (exitCode, signal) =>
      failWith(`the server exited (code ${exitCode}, signal ${signal}) before listening`),
    );
    if (serverProcess.stderr !== null) {
      createInterface({ input: serverProcess.stderr }).on("line", (line) => outputLines.push(line));
    }
    if (serverProcess.stdout === null) {
      failWith("the server has no stdout");
      return;
    }
    // Reading every line until the end also keeps the pipe from filling and blocking the server.
    createInterface({ input: serverProcess.stdout }).on("line", (line) => {
      outputLines.push(line);
      const logLine = parseLogLine(line);
      const isStartupLine =
        typeof logLine?.message === "string" && logLine.message.startsWith(startupMessage);
      if (isStartupLine && typeof logLine?.address === "string") {
        clearTimeout(startupTimer);
        serverProcess.removeAllListeners("exit");
        resolve({ origin: `http://${logLine.address}` });
      }
    });
  });
}

function parseLogLine(line: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(line);
    return typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** Kills the binary, if it still runs, and waits until it has exited. */
function stopServer(serverProcess: ChildProcess): Promise<void> {
  if (serverProcess.exitCode !== null || serverProcess.signalCode !== null) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    serverProcess.once("exit", () => resolve());
    serverProcess.kill();
  });
}

/**
 * The test with a `server` fixture: each test gets its own fresh server, killed when the test
 * ends, and its page and `request` use the server's origin as baseURL. `serverSettings` adds
 * environment settings to the server, such as
 * `test.use({ serverSettings: { DBTABLESKETCH_SETUP_TOKEN: setupToken } })`.
 */
export const test = base.extend<{
  serverSettings: Record<string, string>;
  server: RunningServer;
}>({
  serverSettings: [{}, { option: true }],
  server: async ({ serverSettings }, use, testInfo) => {
    mkdirSync(testInfo.outputDir, { recursive: true });
    const dataFolder = testInfo.outputPath("data");
    const port = await findFreePort();
    const serverProcess = spawn(
      serverBinaryPath(),
      ["--host", "127.0.0.1", "--port", String(port), "--data-dir", dataFolder],
      {
        cwd: testInfo.outputDir,
        env: serverEnvironment(serverSettings),
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    const outputLines: string[] = [];
    try {
      const { origin } = await startServer(serverProcess, outputLines);
      await use({ origin, dataFolder });
    } finally {
      await stopServer(serverProcess);
      if (testInfo.status !== testInfo.expectedStatus) {
        await testInfo.attach("server output", {
          body: outputLines.join("\n"),
          contentType: "text/plain",
        });
      }
    }
  },
  baseURL: async ({ server }, use) => {
    await use(server.origin);
  },
  storageState: async ({ server }, use) => {
    await use(answeredStorageState(server.origin));
  },
});

export { expect } from "@playwright/test";
