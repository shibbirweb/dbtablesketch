// Checks the server image docker.yml builds (SV-02): what `docker image inspect` shows, and how a
// container of it runs. Each check prints what it checked; any failure exits 1.
//
//     bun scripts/ci/docker-image-checks.ts <image> --version <version> --revision <commit>
//     bun scripts/ci/docker-image-checks.ts <image> --run [--port 8080]
//
// The configuration checks also run `<image> --version` and compare it with the version.
//
// The run starts the image with a fresh named volume and no other setting, waits for `healthy`,
// checks the server's user and the database file in the volume, sets up the admin and stores a
// diagram, then starts a new container on the same volume and finds the session and the diagram
// still there. It never prints the password or the session cookie.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

export const repositoryUrl = "https://github.com/shibbirweb/dbtablesketch";
export const dataFolder = "/data";
export const containerPort = "8080/tcp";
export const databaseFileName = "dbtablesketch.sqlite3";
export const sessionCookieName = "dbtablesketch_session";
export const healthyWithinMilliseconds = 30_000;

/** The part of `docker image inspect`'s `Config` the checks read. */
export type ImageConfig = {
  User?: string;
  Env?: string[] | null;
  ExposedPorts?: Record<string, unknown> | null;
  Volumes?: Record<string, unknown> | null;
  Labels?: Record<string, string> | null;
  Healthcheck?: { Test?: string[] | null } | null;
};

/** One check's outcome: what it checked and, when it failed, why. */
export type CheckResult = { criterion: string; description: string; problem: string | null };

/** What the labels must say for this build. */
export type ExpectedBuild = { version: string; revision: string };

/** The numeric user id in `User` (`65532` or `65532:65532`); null for a name or nothing. */
export function userIdFrom(user: string | undefined): number | null {
  const match = /^(\d+)(:\d+)?$/.exec(user ?? "");
  return match ? Number(match[1]) : null;
}

function check(criterion: string, description: string, problem: string | null): CheckResult {
  return { criterion, description, problem };
}

function sameList(actual: string[], expected: string[]): boolean {
  return (
    actual.length === expected.length && actual.every((value, index) => value === expected[index])
  );
}

/** Every check on the image's configuration (SV-02.3, SV-02.4, SV-02.5, SV-02.8, SV-08.6). */
export function imageConfigChecks(config: ImageConfig, expected: ExpectedBuild): CheckResult[] {
  const results: CheckResult[] = [];

  const userId = userIdFrom(config.User);
  results.push(
    check(
      "SV-02.3",
      "Config.User is a numeric user id other than 0",
      userId === null
        ? `Config.User is "${config.User ?? ""}", not a numeric user id`
        : userId === 0
          ? "Config.User is 0 (root)"
          : null,
    ),
  );

  const volumes = Object.keys(config.Volumes ?? {});
  results.push(
    check(
      "SV-02.4",
      `the one volume is ${dataFolder}`,
      sameList(volumes, [dataFolder]) ? null : `the volumes are [${volumes.join(", ")}]`,
    ),
  );

  const ports = Object.keys(config.ExposedPorts ?? {});
  results.push(
    check(
      "SV-02.4",
      `the image exposes ${containerPort}`,
      sameList(ports, [containerPort]) ? null : `the exposed ports are [${ports.join(", ")}]`,
    ),
  );

  const environment = config.Env ?? [];
  for (const setting of [
    `DBTABLESKETCH_DATA_DIR=${dataFolder}`,
    "DBTABLESKETCH_HOST=0.0.0.0",
    "DBTABLESKETCH_PORT=8080",
  ]) {
    results.push(
      check(
        "SV-02.4",
        `the environment sets ${setting}`,
        environment.includes(setting) ? null : `${setting} is not in Config.Env`,
      ),
    );
  }

  const installMethodSetting = "DBTABLESKETCH_INSTALL_METHOD=docker";
  results.push(
    check(
      "SV-08.6",
      `the environment sets ${installMethodSetting}`,
      environment.includes(installMethodSetting)
        ? null
        : `${installMethodSetting} is not in Config.Env`,
    ),
  );

  const healthTest = config.Healthcheck?.Test ?? [];
  const [healthForm, healthProgram, ...healthArguments] = healthTest;
  results.push(
    check(
      "SV-02.5",
      "the HEALTHCHECK runs `dbtablesketch healthcheck` without a shell",
      healthForm === "CMD" &&
        (healthProgram ?? "").split("/").at(-1) === "dbtablesketch" &&
        sameList(healthArguments, ["healthcheck"])
        ? null
        : `the health check is [${healthTest.join(", ")}]`,
    ),
  );

  const labels = config.Labels ?? {};
  for (const [label, value] of [
    ["org.opencontainers.image.source", repositoryUrl],
    ["org.opencontainers.image.version", expected.version],
    ["org.opencontainers.image.revision", expected.revision],
    ["org.opencontainers.image.licenses", "AGPL-3.0-only"],
  ] as const) {
    results.push(
      check(
        "SV-02.8",
        `the label ${label} is "${value}"`,
        labels[label] === value ? null : `found "${labels[label] ?? ""}"`,
      ),
    );
  }

  return results;
}

/** SV-02.2: `docker run --rm <image> --version` prints `dbtablesketch <version>`. */
export function versionOutputCheck(output: string, version: string): CheckResult {
  const expected = `dbtablesketch ${version}`;
  return check(
    "SV-02.2",
    `\`--version\` prints "${expected}"`,
    output.trim() === expected ? null : `it printed "${output.trim()}"`,
  );
}

/** The user ids of the processes `docker top <container> -o pid,uid` lists. */
export function processUserIds(processList: string): number[] {
  const [header = "", ...rows] = processList.trim().split("\n");
  const userColumn = header.trim().split(/\s+/).indexOf("UID");
  if (userColumn < 0) {
    return [];
  }
  return rows
    .map((row) => row.trim().split(/\s+/)[userColumn])
    .filter((value): value is string => value !== undefined && /^\d+$/.test(value))
    .map(Number);
}

/** The first file in a tar archive (as `docker cp <container>:<path> -` writes it). */
export type ArchiveEntry = { name: string; userId: number };

const tarBlockBytes = 512;

function tarText(header: Uint8Array, start: number, length: number): string {
  const field = header.subarray(start, start + length);
  const end = field.indexOf(0);
  return new TextDecoder().decode(end < 0 ? field : field.subarray(0, end)).trim();
}

/** The name and owner of the first regular file in a tar archive, skipping PAX headers. */
export function firstArchiveEntry(archive: Uint8Array): ArchiveEntry | null {
  let offset = 0;
  while (offset + tarBlockBytes <= archive.length) {
    const header = archive.subarray(offset, offset + tarBlockBytes);
    const name = tarText(header, 0, 100);
    if (name === "") {
      return null;
    }
    const entryType = tarText(header, 156, 1);
    const size = Number.parseInt(tarText(header, 124, 12) || "0", 8);
    if (entryType === "0" || entryType === "") {
      return { name, userId: Number.parseInt(tarText(header, 108, 8) || "0", 8) };
    }
    offset += tarBlockBytes + Math.ceil(size / tarBlockBytes) * tarBlockBytes;
  }
  return null;
}

/** The session cookie as a `Cookie` header pair, from a response's `Set-Cookie` headers. */
export function sessionCookieFrom(setCookieHeaders: string[]): string | null {
  for (const header of setCookieHeaders) {
    const pair = header.split(";")[0]?.trim() ?? "";
    if (pair.startsWith(`${sessionCookieName}=`) && pair.length > sessionCookieName.length + 1) {
      return pair;
    }
  }
  return null;
}

/** Prints the results and returns how many failed. */
function reportChecks(results: CheckResult[]): number {
  for (const result of results) {
    if (result.problem === null) {
      console.log(`ok    ${result.criterion} ${result.description}`);
    } else {
      console.log(`FAIL  ${result.criterion} ${result.description}: ${result.problem}`);
    }
  }
  return results.filter((result) => result.problem !== null).length;
}

class CheckFailed extends Error {}

function docker(dockerArguments: string[]): string {
  const result = Bun.spawnSync(["docker", ...dockerArguments], { stdout: "pipe", stderr: "pipe" });
  if (result.exitCode !== 0) {
    throw new Error(`docker ${dockerArguments[0]} failed: ${result.stderr.toString().trim()}`);
  }
  return result.stdout.toString().trim();
}

function dockerBytes(dockerArguments: string[]): Uint8Array {
  const result = Bun.spawnSync(["docker", ...dockerArguments], { stdout: "pipe", stderr: "pipe" });
  if (result.exitCode !== 0) {
    throw new Error(`docker ${dockerArguments[0]} failed: ${result.stderr.toString().trim()}`);
  }
  return new Uint8Array(result.stdout);
}

function inspectImage(image: string): ImageConfig {
  return JSON.parse(docker(["image", "inspect", "--format", "{{json .Config}}", image]));
}

function passed(criterion: string, description: string): void {
  console.log(`ok    ${criterion} ${description}`);
}

function requireCheck(condition: boolean, criterion: string, description: string, problem: string) {
  if (!condition) {
    throw new CheckFailed(`FAIL  ${criterion} ${description}: ${problem}`);
  }
  passed(criterion, description);
}

/** Starts the image with the volume at /data and the port published, and no other setting. */
function startContainer(image: string, volume: string, port: number): string {
  return docker([
    "run",
    "--detach",
    "--publish",
    `127.0.0.1:${port}:8080`,
    "--volume",
    `${volume}:${dataFolder}`,
    image,
  ]);
}

/** Waits until Docker reports the container `healthy`; returns how long it took. */
async function waitUntilHealthy(container: string, startedAt: number): Promise<number> {
  while (Date.now() - startedAt < healthyWithinMilliseconds) {
    const status = docker(["inspect", "--format", "{{.State.Health.Status}}", container]);
    if (status === "healthy") {
      return Date.now() - startedAt;
    }
    if (status === "unhealthy") {
      throw new CheckFailed("FAIL  SV-02.5 the container became unhealthy");
    }
    await Bun.sleep(500);
  }
  throw new CheckFailed(
    `FAIL  SV-02.5 the container is not healthy within ${healthyWithinMilliseconds / 1000} seconds`,
  );
}

async function startHealthyContainer(
  image: string,
  volume: string,
  port: number,
  containers: string[],
): Promise<string> {
  const startedAt = Date.now();
  const container = startContainer(image, volume, port);
  containers.push(container);
  const elapsed = await waitUntilHealthy(container, startedAt);
  passed("SV-02.5", `the container reported healthy after ${(elapsed / 1000).toFixed(1)} seconds`);
  return container;
}

function stopContainer(container: string, containers: string[]): void {
  docker(["stop", container]);
  docker(["rm", container]);
  containers.splice(containers.indexOf(container), 1);
}

const diagramFixturePath = join(
  import.meta.dir,
  "..",
  "..",
  "crates",
  "dbtablesketch-server",
  "tests",
  "fixtures",
  "library-seven-tables.dbts.json",
);

/** The run checks (SV-02.3, SV-02.4, SV-02.5); throws CheckFailed on the first failure. */
async function runContainerChecks(image: string, port: number): Promise<void> {
  const volume = `dbtablesketch-check-${crypto.randomUUID().slice(0, 8)}`;
  const containers: string[] = [];
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    docker(["volume", "create", volume]);
    const imageUserId = userIdFrom(inspectImage(image).User);

    const firstContainer = await startHealthyContainer(image, volume, port, containers);

    const processUsers = processUserIds(docker(["top", firstContainer, "-o", "pid,uid"]));
    requireCheck(
      processUsers.length > 0 && processUsers.every((userId) => userId === imageUserId),
      "SV-02.3",
      `the server process runs as the image's user ${imageUserId}`,
      `the container's processes run as [${processUsers.join(", ")}]`,
    );

    const databaseArchive = dockerBytes([
      "cp",
      `${firstContainer}:${dataFolder}/${databaseFileName}`,
      "-",
    ]);
    const databaseEntry = firstArchiveEntry(databaseArchive);
    requireCheck(
      databaseEntry?.name === databaseFileName && databaseEntry.userId === imageUserId,
      "SV-02.3",
      `the server wrote ${dataFolder}/${databaseFileName} in the fresh volume as its user`,
      databaseEntry === null
        ? "no file in the archive"
        : `found ${databaseEntry.name} owned by ${databaseEntry.userId}`,
    );

    // A password made at run time; neither it nor the session cookie is ever printed.
    const adminEmail = "admin@example.com";
    const setupResponse = await fetch(`${baseUrl}/api/setup`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Image check admin",
        email: adminEmail,
        password: `check-${crypto.randomUUID()}`,
      }),
    });
    const sessionCookie = sessionCookieFrom(setupResponse.headers.getSetCookie());
    requireCheck(
      setupResponse.status === 201 && sessionCookie !== null,
      "SV-02.4",
      "the admin is set up and signed in through the API",
      `POST /api/setup answered ${setupResponse.status}${sessionCookie ? "" : " without a session cookie"}`,
    );
    const cookieHeader = { cookie: sessionCookie ?? "" };

    const diagramDocument = JSON.parse(readFileSync(diagramFixturePath, "utf8"));
    const createResponse = await fetch(`${baseUrl}/api/diagrams`, {
      method: "POST",
      headers: { ...cookieHeader, "content-type": "application/json" },
      body: JSON.stringify(diagramDocument),
    });
    const created = (await createResponse.json().catch(() => ({}))) as { id?: string };
    requireCheck(
      createResponse.status === 201 && typeof created.id === "string",
      "SV-02.4",
      "a diagram is stored",
      `POST /api/diagrams answered ${createResponse.status}`,
    );

    stopContainer(firstContainer, containers);
    passed("SV-02.4", "the first container is stopped and removed");

    await startHealthyContainer(image, volume, port, containers);

    const sessionResponse = await fetch(`${baseUrl}/api/auth/session`, { headers: cookieHeader });
    const session = (await sessionResponse.json().catch(() => ({}))) as {
      user?: { email?: string; role?: string };
    };
    requireCheck(
      sessionResponse.status === 200 &&
        session.user?.email === adminEmail &&
        session.user.role === "admin",
      "SV-02.4",
      "a new container on the same volume keeps the admin and the session",
      `GET /api/auth/session answered ${sessionResponse.status}`,
    );

    const diagramResponse = await fetch(`${baseUrl}/api/diagrams/${created.id}`, {
      headers: cookieHeader,
    });
    const diagram = (await diagramResponse.json().catch(() => ({}))) as { document?: unknown };
    requireCheck(
      diagramResponse.status === 200 && Bun.deepEquals(diagram.document, diagramDocument),
      "SV-02.4",
      "a new container on the same volume keeps the stored diagram",
      `GET /api/diagrams/<id> answered ${diagramResponse.status}${diagramResponse.status === 200 ? " with another document" : ""}`,
    );
  } catch (error) {
    for (const container of containers) {
      const logs = Bun.spawnSync(["docker", "logs", "--tail", "40", container], {
        stdout: "pipe",
        stderr: "pipe",
      });
      console.log(`Last log lines of container ${container.slice(0, 12)}:`);
      console.log(`${logs.stdout.toString()}${logs.stderr.toString()}`.trim());
    }
    throw error;
  } finally {
    for (const container of containers) {
      Bun.spawnSync(["docker", "rm", "--force", container], { stdout: "ignore", stderr: "ignore" });
    }
    Bun.spawnSync(["docker", "volume", "rm", "--force", volume], {
      stdout: "ignore",
      stderr: "ignore",
    });
  }
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    args: Bun.argv.slice(2),
    allowPositionals: true,
    options: {
      version: { type: "string" },
      revision: { type: "string" },
      run: { type: "boolean", default: false },
      port: { type: "string", default: "8080" },
    },
  });
  const [image] = positionals;
  if (!image) {
    console.error(
      "Usage: bun scripts/ci/docker-image-checks.ts <image> (--version <version> --revision <commit> | --run [--port 8080])",
    );
    process.exit(2);
  }
  if (values.run) {
    try {
      await runContainerChecks(image, Number(values.port));
    } catch (error) {
      console.log(error instanceof CheckFailed ? error.message : `FAIL  ${String(error)}`);
      process.exit(1);
    }
    console.log("Every run check passed.");
  } else {
    if (!values.version || !values.revision) {
      console.error("The configuration checks need --version and --revision.");
      process.exit(2);
    }
    const failures = reportChecks([
      ...imageConfigChecks(inspectImage(image), {
        version: values.version,
        revision: values.revision,
      }),
      versionOutputCheck(docker(["run", "--rm", image, "--version"]), values.version),
    ]);
    if (failures > 0) {
      console.log(`${failures} image check(s) failed.`);
      process.exit(1);
    }
    console.log("Every image check passed.");
  }
}
