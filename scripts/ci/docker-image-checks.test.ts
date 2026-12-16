// The pure parts of the image checks docker.yml runs on the server image (SV-02).
import { describe, expect, test } from "bun:test";

import {
  firstArchiveEntry,
  type ImageConfig,
  imageConfigChecks,
  processUserIds,
  sessionCookieFrom,
  userIdFrom,
  versionOutputCheck,
} from "./docker-image-checks";

const expectedBuild = { version: "0.3.0", revision: "065cfdde0123456789abcdef0123456789abcdef" };

const goodConfig: ImageConfig = {
  User: "65532:65532",
  Env: [
    "PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
    "DBTABLESKETCH_DATA_DIR=/data",
    "DBTABLESKETCH_HOST=0.0.0.0",
    "DBTABLESKETCH_PORT=8080",
    "DBTABLESKETCH_INSTALL_METHOD=docker",
  ],
  ExposedPorts: { "8080/tcp": {} },
  Volumes: { "/data": {} },
  Labels: {
    "org.opencontainers.image.title": "DBTableSketch",
    "org.opencontainers.image.source": "https://github.com/shibbirweb/dbtablesketch",
    "org.opencontainers.image.version": "0.3.0",
    "org.opencontainers.image.revision": "065cfdde0123456789abcdef0123456789abcdef",
    "org.opencontainers.image.licenses": "AGPL-3.0-only",
  },
  Healthcheck: { Test: ["CMD", "/usr/local/bin/dbtablesketch", "healthcheck"] },
};

function problemsOf(config: ImageConfig): string[] {
  return imageConfigChecks(config, expectedBuild)
    .filter((result) => result.problem !== null)
    .map((result) => `${result.criterion} ${result.problem}`);
}

/** A tar header block for one entry, as `docker cp` writes it. */
function tarHeader(name: string, entryType: string, userId: number, size: number): Uint8Array {
  const header = new Uint8Array(512);
  const write = (text: string, offset: number) =>
    header.set(new TextEncoder().encode(text), offset);
  write(name, 0);
  write(`${userId.toString(8).padStart(7, "0")}\0`, 108);
  write(`${size.toString(8).padStart(11, "0")}\0`, 124);
  write(entryType, 156);
  return header;
}

describe("image configuration checks", () => {
  test("SV-02.3 SV-02.4 SV-02.5 SV-02.8 SV-08.6 a well-built image passes every check", () => {
    const results = imageConfigChecks(goodConfig, expectedBuild);
    expect(results.filter((result) => result.problem !== null)).toEqual([]);
    expect(new Set(results.map((result) => result.criterion))).toEqual(
      new Set(["SV-02.3", "SV-02.4", "SV-02.5", "SV-02.8", "SV-08.6"]),
    );
  });

  test("SV-08.6 the image tells the update check it is a Docker install", () => {
    expect(
      problemsOf({
        ...goodConfig,
        Env: (goodConfig.Env ?? []).filter(
          (setting) => !setting.startsWith("DBTABLESKETCH_INSTALL_METHOD="),
        ),
      }),
    ).toEqual(["SV-08.6 DBTABLESKETCH_INSTALL_METHOD=docker is not in Config.Env"]);
  });

  test("SV-02.3 the user must be a numeric id other than 0", () => {
    expect(userIdFrom("65532")).toBe(65532);
    expect(userIdFrom("65532:65532")).toBe(65532);
    expect(userIdFrom("nonroot")).toBeNull();
    expect(userIdFrom("")).toBeNull();
    expect(userIdFrom(undefined)).toBeNull();
    expect(problemsOf({ ...goodConfig, User: "" })).toEqual([
      'SV-02.3 Config.User is "", not a numeric user id',
    ]);
    expect(problemsOf({ ...goodConfig, User: "nonroot" })).toHaveLength(1);
    expect(problemsOf({ ...goodConfig, User: "0:0" })).toEqual(["SV-02.3 Config.User is 0 (root)"]);
  });

  test("SV-02.4 the image declares only /data, exposes 8080 and keeps its data there", () => {
    expect(problemsOf({ ...goodConfig, Volumes: { "/data": {}, "/cache": {} } })).toEqual([
      "SV-02.4 the volumes are [/data, /cache]",
    ]);
    expect(problemsOf({ ...goodConfig, Volumes: null })).toEqual(["SV-02.4 the volumes are []"]);
    expect(problemsOf({ ...goodConfig, ExposedPorts: { "3000/tcp": {} } })).toEqual([
      "SV-02.4 the exposed ports are [3000/tcp]",
    ]);
    expect(
      problemsOf({
        ...goodConfig,
        Env: [
          "DBTABLESKETCH_DATA_DIR=/var/lib/dbtablesketch",
          "DBTABLESKETCH_PORT=8080",
          "DBTABLESKETCH_INSTALL_METHOD=docker",
        ],
      }),
    ).toEqual([
      "SV-02.4 DBTABLESKETCH_DATA_DIR=/data is not in Config.Env",
      "SV-02.4 DBTABLESKETCH_HOST=0.0.0.0 is not in Config.Env",
    ]);
  });

  test("SV-02.5 the health check runs the binary's healthcheck command without a shell", () => {
    expect(
      problemsOf({
        ...goodConfig,
        Healthcheck: {
          Test: ["CMD-SHELL", "curl -f http://localhost:8080/api/health || exit 1"],
        },
      }),
    ).toHaveLength(1);
    expect(
      problemsOf({ ...goodConfig, Healthcheck: { Test: ["CMD", "/usr/bin/curl", "healthcheck"] } }),
    ).toHaveLength(1);
    expect(problemsOf({ ...goodConfig, Healthcheck: null })).toEqual([
      "SV-02.5 the health check is []",
    ]);
  });

  test("SV-02.8 the OCI labels name the repository, version, commit and license", () => {
    expect(
      problemsOf({
        ...goodConfig,
        Labels: {
          ...goodConfig.Labels,
          "org.opencontainers.image.revision": "unknown",
          "org.opencontainers.image.licenses": "AGPL-3.0",
        },
      }),
    ).toEqual(['SV-02.8 found "unknown"', 'SV-02.8 found "AGPL-3.0"']);
    expect(
      problemsOf({ ...goodConfig, Labels: null }).filter((problem) =>
        problem.startsWith("SV-02.8"),
      ),
    ).toHaveLength(4);
    expect(
      imageConfigChecks(goodConfig, { ...expectedBuild, version: "0.4.0" }).filter(
        (result) => result.problem !== null,
      ),
    ).toHaveLength(1);
  });
});

describe("version output check", () => {
  test("SV-02.2 `--version` must print dbtablesketch and the image's version", () => {
    expect(versionOutputCheck("dbtablesketch 0.2.0-beta.3\n", "0.2.0-beta.3").problem).toBeNull();
    expect(versionOutputCheck("dbtablesketch 0.2.0-beta.2", "0.2.0-beta.3").problem).toBe(
      'it printed "dbtablesketch 0.2.0-beta.2"',
    );
    expect(versionOutputCheck("", "1.4.2").problem).toBe('it printed ""');
  });
});

describe("run check helpers", () => {
  test("SV-02.3 the process user ids come from docker top's UID column", () => {
    expect(processUserIds("PID                 UID\n12345               65532\n")).toEqual([65532]);
    expect(processUserIds("UID PID\n0 1\n65532 40\n")).toEqual([0, 65532]);
    expect(processUserIds("PID\n12345\n")).toEqual([]);
    expect(processUserIds("")).toEqual([]);
  });

  test("SV-02.3 the database file's owner is read from docker cp's archive", () => {
    const content = new Uint8Array(512);
    const archive = new Uint8Array([
      ...tarHeader("dbtablesketch.sqlite3", "0", 65532, 100),
      ...content,
      ...new Uint8Array(1024),
    ]);
    expect(firstArchiveEntry(archive)).toEqual({ name: "dbtablesketch.sqlite3", userId: 65532 });

    const withPaxHeader = new Uint8Array([
      ...tarHeader("PaxHeaders/dbtablesketch.sqlite3", "x", 0, 30),
      ...new Uint8Array(512),
      ...tarHeader("dbtablesketch.sqlite3", "0", 65532, 0),
      ...new Uint8Array(1024),
    ]);
    expect(firstArchiveEntry(withPaxHeader)).toEqual({
      name: "dbtablesketch.sqlite3",
      userId: 65532,
    });
    expect(firstArchiveEntry(new Uint8Array(1024))).toBeNull();
    expect(firstArchiveEntry(new Uint8Array(0))).toBeNull();
  });

  test("SV-02.4 the session cookie is taken from the Set-Cookie headers as a Cookie pair", () => {
    const token = crypto.randomUUID();
    expect(
      sessionCookieFrom([
        "theme=dark; Path=/",
        `dbtablesketch_session=${token}; Path=/; HttpOnly; SameSite=Lax`,
      ]),
    ).toBe(`dbtablesketch_session=${token}`);
    expect(sessionCookieFrom(["dbtablesketch_session=; Max-Age=0"])).toBeNull();
    expect(sessionCookieFrom([])).toBeNull();
  });
});
