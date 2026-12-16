// The smoke test every release archive passes on a runner of its own OS and architecture before
// anything is published (DR-05.2, DR-05.3, docs/plans/08-releases.md):
//
//     bun scripts/release/smoke-test-binary.ts <archive> --version <version> [--static]
//
// It unpacks the archive into a new temp folder, checks that it holds the binary, LICENSE and
// README.md, that `dbtablesketch --version` prints the version, and with `--static` (the Linux
// targets) that `file` calls the binary statically linked. Then it starts the binary on
// 127.0.0.1 and a free port with an empty data folder, and checks that `/api/health` answers 200
// within 30 seconds, that `/` answers the app's HTML and that one hashed script file the HTML
// names answers 200. It always stops the server and removes the folder, and exits 1 naming the
// first check that failed.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";

/** How long the server has to answer `/api/health` with 200 (DR-05.2). */
export const healthTimeoutMilliseconds = 30_000;

// Pure checks

/** Why `--version` printed the wrong thing, or null when it printed `dbtablesketch <version>` (DR-05.3). */
export function versionOutputProblem(output: string, version: string): string | null {
  const expected = `dbtablesketch ${version}`;
  const printed = output.trim();
  if (printed === expected) {
    return null;
  }
  return `\`dbtablesketch --version\` printed "${printed}", not "${expected}".`;
}

/** The path of the first hashed script file the app's HTML names (`/_app/immutable/...js`), or null. */
export function hashedScriptPath(html: string): string | null {
  const match = /["'(](\/[^"'()\s]*_app\/immutable\/[^"'()\s]+\.js)["')]/.exec(html);
  return match?.[1] ?? null;
}

/** Why `file <binary>` does not describe a statically linked binary, or null when it does (DR-05.2). */
export function staticLinkProblem(fileDescription: string): string | null {
  if (/statically linked|static-pie linked/.test(fileDescription)) {
    return null;
  }
  return `The binary is not statically linked: file says "${fileDescription.trim()}".`;
}

/** The command that unpacks an archive into a folder: Windows' own bsdtar for the zip. */
export function extractCommand({
  archivePath,
  folder,
  platform,
}: {
  archivePath: string;
  folder: string;
  platform: NodeJS.Platform;
}): { command: string; args: string[] } {
  if (archivePath.endsWith(".zip")) {
    const command =
      platform === "win32"
        ? join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe")
        : "tar";
    return { command, args: ["-xf", archivePath, "-C", folder] };
  }
  return { command: "tar", args: ["-xzf", archivePath, "-C", folder] };
}

// The run

function runOrThrow(command: string, args: string[]): string {
  const result = spawnSync(command, args, { encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(
      `${command} ${args.join(" ")} failed: ${result.stderr || result.error?.message}`,
    );
  }
  return result.stdout;
}

function freePort(): Promise<number> {
  return new Promise((resolvePort, rejectPort) => {
    const probe = createServer();
    probe.once("error", rejectPort);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      const port = typeof address === "object" && address !== null ? address.port : 0;
      probe.close(() => resolvePort(port));
    });
  });
}

function pass(message: string): void {
  console.log(`ok   ${message}`);
}

async function waitForHealth(
  baseUrl: string,
  server: ReturnType<typeof Bun.spawn>,
): Promise<number> {
  const startedAt = Date.now();
  let lastAnswer = "no answer";
  while (Date.now() - startedAt < healthTimeoutMilliseconds) {
    if (server.exitCode !== null) {
      throw new Error(`The server exited with code ${server.exitCode} before it was healthy.`);
    }
    try {
      const response = await fetch(`${baseUrl}/api/health`, {
        signal: AbortSignal.timeout(2_000),
      });
      if (response.status === 200) {
        return Date.now() - startedAt;
      }
      lastAnswer = `status ${response.status}`;
    } catch (error) {
      lastAnswer = error instanceof Error ? error.message : String(error);
    }
    await Bun.sleep(250);
  }
  throw new Error(
    `/api/health did not answer 200 within ${healthTimeoutMilliseconds / 1000} seconds (last: ${lastAnswer}).`,
  );
}

/** Unpacks the archive and runs every check on it; throws naming the first that fails. */
export async function smokeTestArchive({
  archivePath,
  version,
  shouldCheckStatic,
}: {
  archivePath: string;
  version: string;
  shouldCheckStatic: boolean;
}): Promise<void> {
  const folder = mkdtempSync(join(tmpdir(), "dbtablesketch-smoke-"));
  let server: ReturnType<typeof Bun.spawn> | null = null;
  try {
    const { command, args } = extractCommand({
      archivePath,
      folder,
      platform: process.platform,
    });
    runOrThrow(command, args);
    const binaryName = process.platform === "win32" ? "dbtablesketch.exe" : "dbtablesketch";
    for (const entryName of [binaryName, "LICENSE", "README.md"]) {
      if (!existsSync(join(folder, entryName))) {
        throw new Error(`The archive has no ${entryName} at its top.`);
      }
    }
    pass(`the archive holds ${binaryName}, LICENSE and README.md`);
    const binaryPath = join(folder, binaryName);

    const versionProblem = versionOutputProblem(runOrThrow(binaryPath, ["--version"]), version);
    if (versionProblem !== null) {
      throw new Error(versionProblem);
    }
    pass(`--version prints dbtablesketch ${version}`);

    if (shouldCheckStatic) {
      const linkProblem = staticLinkProblem(runOrThrow("file", ["-b", binaryPath]));
      if (linkProblem !== null) {
        throw new Error(linkProblem);
      }
      pass("the binary is statically linked");
    }

    const dataFolder = join(folder, "data");
    mkdirSync(dataFolder);
    const port = await freePort();
    const baseUrl = `http://127.0.0.1:${port}`;
    server = Bun.spawn([binaryPath], {
      cwd: folder,
      env: {
        ...process.env,
        DBTABLESKETCH_DATA_DIR: dataFolder,
        DBTABLESKETCH_HOST: "127.0.0.1",
        DBTABLESKETCH_PORT: String(port),
      },
      stdout: "inherit",
      stderr: "inherit",
    });
    const healthyAfter = await waitForHealth(baseUrl, server);
    pass(`/api/health answered 200 after ${healthyAfter} ms with an empty data folder`);

    const pageResponse = await fetch(`${baseUrl}/`);
    const html = await pageResponse.text();
    const contentType = pageResponse.headers.get("content-type") ?? "";
    if (pageResponse.status !== 200 || !contentType.includes("text/html")) {
      throw new Error(`/ answered ${pageResponse.status} ${contentType}, not the app's HTML.`);
    }
    const scriptPath = hashedScriptPath(html);
    if (scriptPath === null) {
      throw new Error("/ answered HTML that names no /_app/immutable/ script file.");
    }
    pass("/ answers the app's HTML");

    const scriptResponse = await fetch(`${baseUrl}${scriptPath}`);
    await scriptResponse.arrayBuffer();
    if (scriptResponse.status !== 200) {
      throw new Error(`${scriptPath} answered ${scriptResponse.status}, not 200.`);
    }
    pass(`${scriptPath} answers 200`);
  } finally {
    if (server !== null) {
      server.kill();
      await server.exited;
    }
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    args: Bun.argv.slice(2),
    allowPositionals: true,
    options: {
      version: { type: "string" },
      static: { type: "boolean", default: false },
    },
  });
  const [archivePath] = positionals;
  if (positionals.length !== 1 || archivePath === undefined || !values.version) {
    console.error(
      "Usage: bun scripts/release/smoke-test-binary.ts <archive> --version <version> [--static]",
    );
    process.exit(2);
  }
  try {
    await smokeTestArchive({
      archivePath,
      version: values.version,
      shouldCheckStatic: values.static,
    });
    console.log(`The smoke test passed for ${archivePath}.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
