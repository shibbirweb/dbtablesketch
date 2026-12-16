import { afterAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  type ArchiveRecord,
  archiveCommand,
  archiveFileName,
  type BinaryReleaseRunContext,
  binaryReleasePlan,
  buildMatrix,
  manifestProblems,
  packArchive,
  releaseManifest,
  releaseTargetNamed,
  releaseTargets,
  sha256SumsText,
  tagVersionProblem,
  writeReleaseManifest,
  writeSha256Sums,
} from "./release-assets";

const scratchFolder = mkdtempSync(join(tmpdir(), "release-assets-"));

afterAll(() => {
  rmSync(scratchFolder, { recursive: true, force: true });
});

function newFolder(name: string): string {
  const folder = join(scratchFolder, name);
  mkdirSync(folder, { recursive: true });
  return folder;
}

function run(command: string, args: string[], workingFolder?: string): string {
  const result = spawnSync(command, args, { encoding: "utf8", cwd: workingFolder });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed: ${result.stderr}`);
  }
  return result.stdout;
}

function isBsdTar(): boolean {
  const result = spawnSync("tar", ["--version"], { encoding: "utf8" });
  return result.status === 0 && result.stdout.includes("bsdtar");
}

const fakeHash = (character: string): string => character.repeat(64);

function archiveRecords(version: string): ArchiveRecord[] {
  return releaseTargets.map((releaseTarget, index) => ({
    target: releaseTarget.target,
    os: releaseTarget.os,
    architecture: releaseTarget.architecture,
    file_name: archiveFileName(version, releaseTarget),
    size: 1000 + index,
    sha256: fakeHash(String(index)),
  }));
}

describe("release targets and archive names", () => {
  test("DR-05.1 every target has its archive name for a beta and a stable version", () => {
    expect(releaseTargets.map((releaseTarget) => releaseTarget.target)).toEqual([
      "x86_64-unknown-linux-musl",
      "aarch64-unknown-linux-musl",
      "x86_64-apple-darwin",
      "aarch64-apple-darwin",
      "x86_64-pc-windows-msvc",
    ]);
    const expectedNames: Record<string, string[]> = {
      "0.2.0-beta.3": [
        "dbtablesketch-0.2.0-beta.3-x86_64-unknown-linux-musl.tar.gz",
        "dbtablesketch-0.2.0-beta.3-aarch64-unknown-linux-musl.tar.gz",
        "dbtablesketch-0.2.0-beta.3-x86_64-apple-darwin.tar.gz",
        "dbtablesketch-0.2.0-beta.3-aarch64-apple-darwin.tar.gz",
        "dbtablesketch-0.2.0-beta.3-x86_64-pc-windows-msvc.zip",
      ],
      "1.4.2": [
        "dbtablesketch-1.4.2-x86_64-unknown-linux-musl.tar.gz",
        "dbtablesketch-1.4.2-aarch64-unknown-linux-musl.tar.gz",
        "dbtablesketch-1.4.2-x86_64-apple-darwin.tar.gz",
        "dbtablesketch-1.4.2-aarch64-apple-darwin.tar.gz",
        "dbtablesketch-1.4.2-x86_64-pc-windows-msvc.zip",
      ],
    };
    for (const [version, names] of Object.entries(expectedNames)) {
      expect(
        releaseTargets.map((releaseTarget) => archiveFileName(version, releaseTarget)),
      ).toEqual(names);
    }
    for (const releaseTarget of releaseTargets) {
      const isWindows = releaseTarget.os === "windows";
      expect(releaseTarget.archiveFormat).toBe(isWindows ? "zip" : "tar.gz");
      expect(releaseTarget.binaryName).toBe(isWindows ? "dbtablesketch.exe" : "dbtablesketch");
      expect(releaseTarget.target.startsWith(releaseTarget.architecture)).toBe(true);
    }
    expect(() => archiveFileName("v1.4.2", releaseTargets[0]!)).toThrow("is not a release version");
    expect(() => releaseTargetNamed("x86_64-unknown-linux-gnu")).toThrow("is not a release target");
  });

  test("DR-05.1 every target builds on a runner of its own OS and architecture", () => {
    expect(
      Object.fromEntries(
        releaseTargets.map((releaseTarget) => [releaseTarget.target, releaseTarget.runner]),
      ),
    ).toEqual({
      "x86_64-unknown-linux-musl": "ubuntu-24.04",
      "aarch64-unknown-linux-musl": "ubuntu-24.04-arm",
      "x86_64-apple-darwin": "macos-15-intel",
      "aarch64-apple-darwin": "macos-15",
      "x86_64-pc-windows-msvc": "windows-2025",
    });
  });

  test("DR-05.1 pack puts the binary, LICENSE and README.md in the archive", () => {
    const fakeBinary = join(newFolder("pack-input"), "built-binary");
    writeFileSync(fakeBinary, "#!/bin/sh\necho fake\n");
    const outFolder = newFolder("pack-output");
    const linuxTarget = releaseTargetNamed("x86_64-unknown-linux-musl");
    const archivePath = packArchive({
      releaseTarget: linuxTarget,
      binaryPath: fakeBinary,
      outFolder,
      version: "0.2.0-beta.3",
    });
    expect(archivePath).toBe(
      join(outFolder, "dbtablesketch-0.2.0-beta.3-x86_64-unknown-linux-musl.tar.gz"),
    );
    const entries = run("tar", ["-tzf", archivePath]).split("\n").filter(Boolean).sort();
    expect(entries).toEqual(["LICENSE", "README.md", "dbtablesketch"]);
    const unpackFolder = newFolder("pack-unpacked");
    run("tar", ["-xzf", archivePath, "-C", unpackFolder]);
    expect(statSync(join(unpackFolder, "dbtablesketch")).mode & 0o111).not.toBe(0);
    expect(readFileSync(join(unpackFolder, "LICENSE"), "utf8")).toContain(
      "GNU AFFERO GENERAL PUBLIC LICENSE",
    );
  });

  test("DR-05.1 the Windows zip is written by bsdtar", () => {
    const windowsTarget = releaseTargetNamed("x86_64-pc-windows-msvc");
    const entryNames = [windowsTarget.binaryName, "LICENSE", "README.md"];
    const onWindows = archiveCommand({
      archiveFormat: "zip",
      archivePath: "out.zip",
      stagingFolder: "staging",
      entryNames,
      platform: "win32",
    });
    expect(onWindows.command.endsWith("tar.exe")).toBe(true);
    expect(onWindows.command).toContain("System32");
    expect(onWindows.args).toEqual(["-a", "-c", "-f", "out.zip", "-C", "staging", ...entryNames]);
    expect(
      archiveCommand({
        archiveFormat: "tar.gz",
        archivePath: "out.tar.gz",
        stagingFolder: "staging",
        entryNames,
        platform: "linux",
      }),
    ).toEqual({ command: "tar", args: ["-czf", "out.tar.gz", "-C", "staging", ...entryNames] });
    if (!isBsdTar()) {
      return;
    }
    const fakeBinary = join(newFolder("zip-input"), "built-binary.exe");
    writeFileSync(fakeBinary, "MZ fake");
    const archivePath = packArchive({
      releaseTarget: windowsTarget,
      binaryPath: fakeBinary,
      outFolder: newFolder("zip-output"),
      version: "1.4.2",
    });
    expect(readFileSync(archivePath).subarray(0, 2).toString("latin1")).toBe("PK");
    const entries = run("tar", ["-tf", archivePath]).split("\n").filter(Boolean).sort();
    expect(entries).toEqual(["LICENSE", "README.md", "dbtablesketch.exe"]);
  });
});

describe("the tag", () => {
  test("DR-05.3 a tag whose version differs from the repository's is a problem", () => {
    expect(tagVersionProblem("v0.2.0", "0.2.0")).toBeNull();
    expect(tagVersionProblem("v0.2.0-beta.1", "0.2.0-beta.1")).toBeNull();
    expect(tagVersionProblem("v0.2.1", "0.2.0")).toContain(
      "differs from the repository's version 0.2.0",
    );
    expect(tagVersionProblem("0.2.0", "0.2.0")).toContain('does not start with "v"');
    expect(tagVersionProblem("v0.2.0-beta.1", "0.2.0")).toContain("differs");
    expect(tagVersionProblem("v0.2.0-rc.1", "0.2.0")).toContain("is not a release version");
  });
});

describe("the plan", () => {
  const pullRequest: BinaryReleaseRunContext = {
    calledChannel: "",
    calledVersion: "",
    calledRevision: "",
    calledDryRun: "",
    eventName: "pull_request",
    releaseFilesChanged: false,
    commitSha: "abc123",
    workspaceVersion: "0.2.0-beta.1",
  };

  test("DR-05.9 a pull request that changes the release files builds a dev dry run", () => {
    expect(binaryReleasePlan({ ...pullRequest, releaseFilesChanged: true })).toEqual({
      shouldBuild: true,
      isDryRun: true,
      version: "0.2.0-beta.1",
      channel: "dev",
      revision: "abc123",
      releaseTag: "",
    });
    expect(binaryReleasePlan({ ...pullRequest, eventName: "workflow_dispatch" }).isDryRun).toBe(
      true,
    );
    expect(binaryReleasePlan(pullRequest).shouldBuild).toBe(false);
    expect(binaryReleasePlan({ ...pullRequest, eventName: "push" }).shouldBuild).toBe(false);
  });

  test("DR-05.3 a call builds its version with its tag, and publishes only when it is no dry run", () => {
    const call = {
      ...pullRequest,
      eventName: "workflow_run",
      calledChannel: "beta",
      calledVersion: "0.3.0-beta.2",
      calledRevision: "def456",
      calledDryRun: "false",
    };
    expect(binaryReleasePlan(call)).toEqual({
      shouldBuild: true,
      isDryRun: false,
      version: "0.3.0-beta.2",
      channel: "beta",
      revision: "def456",
      releaseTag: "v0.3.0-beta.2",
    });
    expect(binaryReleasePlan({ ...call, calledDryRun: "true" }).isDryRun).toBe(true);
    expect(binaryReleasePlan({ ...call, calledRevision: "" }).revision).toBe("abc123");
    expect(binaryReleasePlan({ ...call, calledVersion: "" }).shouldBuild).toBe(false);
    expect(() => binaryReleasePlan({ ...call, calledChannel: "stable" })).toThrow(
      "is a beta version, but the stable channel called",
    );
  });

  test("DR-05.2 every target runs on its own runner when it builds, and on ubuntu-latest when not", () => {
    expect(buildMatrix(true).include).toEqual([...releaseTargets]);
    const idle = buildMatrix(false).include;
    expect(idle.map((entry) => entry.target)).toEqual(
      releaseTargets.map((releaseTarget) => releaseTarget.target),
    );
    expect(new Set(idle.map((entry) => entry.runner))).toEqual(new Set(["ubuntu-latest"]));
  });
});

describe("SHA256SUMS", () => {
  test("DR-05.4 SHA256SUMS has one line per file in the format sha256sum reads", () => {
    const text = sha256SumsText([
      { file_name: "release-manifest.json", sha256: fakeHash("b") },
      { file_name: "dbtablesketch-1.4.2-x86_64-pc-windows-msvc.zip", sha256: fakeHash("a") },
    ]);
    expect(text).toBe(
      `${fakeHash("a")}  dbtablesketch-1.4.2-x86_64-pc-windows-msvc.zip\n${fakeHash("b")}  release-manifest.json\n`,
    );

    const folder = newFolder("sums");
    writeFileSync(join(folder, "first.tar.gz"), "first archive");
    writeFileSync(join(folder, "second.zip"), "second archive");
    writeFileSync(join(folder, "SHA256SUMS"), "an old list that is replaced\n");
    mkdirSync(join(folder, "a-folder"));
    const sumsPath = writeSha256Sums(folder);
    const lines = readFileSync(sumsPath, "utf8").split("\n");
    expect(lines.pop()).toBe("");
    expect(lines.map((line) => line.split("  ")[1])).toEqual(["first.tar.gz", "second.zip"]);
    for (const line of lines) {
      expect(line).toMatch(/^[0-9a-f]{64} {2}\S+$/);
    }
    const checker = Bun.which("sha256sum")
      ? { command: "sha256sum", args: ["-c", "SHA256SUMS"] }
      : Bun.which("shasum")
        ? { command: "shasum", args: ["-a", "256", "-c", "SHA256SUMS"] }
        : null;
    if (checker !== null) {
      run(checker.command, checker.args, folder);
    }
  });
});

describe("the release manifest", () => {
  test("DR-05.6 the manifest lists every archive and passes its schema", () => {
    const beta = releaseManifest({
      version: "0.2.0-beta.3",
      channel: "beta",
      releaseDate: "2026-12-17",
      archives: archiveRecords("0.2.0-beta.3"),
    });
    expect(manifestProblems(beta)).toEqual([]);
    expect(beta.docker_image).toBe("ghcr.io/shibbirweb/dbtablesketch:beta");
    expect(beta.archives.map((record) => record.target)).toEqual(
      releaseTargets.map((releaseTarget) => releaseTarget.target),
    );
    expect(Object.keys(beta)).toEqual([
      "version",
      "channel",
      "release_date",
      "docker_image",
      "archives",
    ]);
    expect(Object.keys(beta.archives[0]!).sort()).toEqual([
      "architecture",
      "file_name",
      "os",
      "sha256",
      "size",
      "target",
    ]);

    const stable = releaseManifest({
      version: "1.4.2",
      channel: "stable",
      releaseDate: "2026-12-17",
      archives: archiveRecords("1.4.2"),
    });
    expect(manifestProblems(stable)).toEqual([]);
    expect(stable.docker_image).toBe("ghcr.io/shibbirweb/dbtablesketch:latest");

    expect(() =>
      releaseManifest({
        version: "1.4.2",
        channel: "beta",
        releaseDate: "2026-12-17",
        archives: [],
      }),
    ).toThrow("is a stable version, not beta");
  });

  test("DR-05.6 a manifest with a missing hash, an unknown channel or a missing archive fails", () => {
    const valid = releaseManifest({
      version: "0.2.0-beta.3",
      channel: "beta",
      releaseDate: "2026-12-17",
      archives: archiveRecords("0.2.0-beta.3"),
    });
    const withoutHash = structuredClone(valid) as unknown as {
      archives: Record<string, unknown>[];
    };
    delete withoutHash.archives[0]!.sha256;
    expect(manifestProblems(withoutHash).join("\n")).toContain("sha256");

    expect(manifestProblems({ ...valid, channel: "edge" }).join("\n")).toContain("/channel");
    expect(manifestProblems({ ...valid, archives: valid.archives.slice(1) }).join("\n")).toContain(
      "/archives",
    );
    expect(manifestProblems({ ...valid, release_date: "17 December 2026" }).join("\n")).toContain(
      "/release_date",
    );
    expect(
      manifestProblems({ ...valid, docker_image: "ghcr.io/shibbirweb/dbtablesketch:latest" }),
    ).toEqual([
      "/docker_image ghcr.io/shibbirweb/dbtablesketch:latest is not ghcr.io/shibbirweb/dbtablesketch:beta",
    ]);
    const twiceLinux = structuredClone(valid);
    twiceLinux.archives[4] = { ...twiceLinux.archives[0]! };
    expect(manifestProblems(twiceLinux).join("\n")).toContain("x86_64-unknown-linux-musl 2 times");
    const wrongName = structuredClone(valid);
    wrongName.archives[0]!.file_name =
      "dbtablesketch-0.2.0-beta.2-x86_64-unknown-linux-musl.tar.gz";
    expect(manifestProblems(wrongName).join("\n")).toContain("is named");
    expect(manifestProblems({ ...valid, extra: true }).join("\n")).toContain(
      "must NOT have additional properties",
    );
  });

  test("DR-05.6 the manifest command reads the five archives' sizes and hashes from the folder", () => {
    const folder = newFolder("manifest");
    for (const releaseTarget of releaseTargets) {
      writeFileSync(
        join(folder, archiveFileName("1.4.2", releaseTarget)),
        `archive for ${releaseTarget.target}`,
      );
    }
    const manifestPath = writeReleaseManifest({
      folder,
      version: "1.4.2",
      channel: "stable",
      releaseDate: "2026-12-17",
    });
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as {
      archives: ArchiveRecord[];
    };
    expect(manifestProblems(manifest)).toEqual([]);
    const sumsText = readFileSync(writeSha256Sums(folder), "utf8");
    for (const record of manifest.archives) {
      expect(record.size).toBe(`archive for ${record.target}`.length);
      expect(sumsText).toContain(`${record.sha256}  ${record.file_name}\n`);
    }
    expect(sumsText).toContain("  release-manifest.json\n");

    rmSync(join(folder, archiveFileName("1.4.2", releaseTargets[2]!)));
    expect(() =>
      writeReleaseManifest({
        folder,
        version: "1.4.2",
        channel: "stable",
        releaseDate: "2026-12-17",
      }),
    ).toThrow("has no dbtablesketch-1.4.2-x86_64-apple-darwin.tar.gz");
  });

  test("DR-05.6 the schema's targets are the release targets", () => {
    const schema = JSON.parse(
      readFileSync(join(import.meta.dir, "schemas", "release-manifest.schema.json"), "utf8"),
    ) as {
      properties: {
        archives: { minItems: number; items: { properties: { target: { enum: string[] } } } };
      };
    };
    expect(schema.properties.archives.items.properties.target.enum).toEqual(
      releaseTargets.map((releaseTarget) => releaseTarget.target),
    );
    expect(schema.properties.archives.minItems).toBe(releaseTargets.length);
  });
});
