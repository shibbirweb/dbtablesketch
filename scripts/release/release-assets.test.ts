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
  hasMacosBuildsFor,
  manifestChannelFor,
  manifestProblems,
  packArchive,
  type ReleaseAssetFile,
  releaseAssetProblems,
  releaseFolderProblems,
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
    dispatchTag: "",
    dispatchTagCommit: "",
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
      imageVersion: "0.2.0-beta.1",
      imageChannel: "beta",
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
      imageVersion: "0.3.0-beta.2",
      imageChannel: "beta",
    });
    expect(binaryReleasePlan({ ...call, calledDryRun: "true" }).isDryRun).toBe(true);
    expect(binaryReleasePlan({ ...call, calledRevision: "" }).revision).toBe("abc123");
    expect(binaryReleasePlan({ ...call, calledVersion: "" })).toMatchObject({
      shouldBuild: false,
      imageVersion: "",
    });
    expect(() => binaryReleasePlan({ ...call, calledChannel: "stable" })).toThrow(
      "is a beta version, but the stable channel called",
    );
  });

  describe("a run by hand", () => {
    const dispatch: BinaryReleaseRunContext = {
      ...pullRequest,
      eventName: "workflow_dispatch",
      commitSha: "branch789",
    };

    test("DR-05.8 a run by hand for a beta tag rebuilds that tag from its commit and publishes", () => {
      expect(
        binaryReleasePlan({
          ...dispatch,
          dispatchTag: "v0.2.0-beta.1",
          dispatchTagCommit: "tag111",
        }),
      ).toEqual({
        shouldBuild: true,
        isDryRun: false,
        version: "0.2.0-beta.1",
        channel: "beta",
        revision: "tag111",
        releaseTag: "v0.2.0-beta.1",
        imageVersion: "",
        imageChannel: "beta",
      });
    });

    test("DR-05.8 a run by hand for a stable tag rebuilds it on the stable channel", () => {
      expect(
        binaryReleasePlan({ ...dispatch, dispatchTag: "v0.2.0", dispatchTagCommit: "tag222" }),
      ).toEqual({
        shouldBuild: true,
        isDryRun: false,
        version: "0.2.0",
        channel: "stable",
        revision: "tag222",
        releaseTag: "v0.2.0",
        imageVersion: "",
        imageChannel: "stable",
      });
    });

    test("DR-05.8 a run by hand with an empty tag stays a dry run of the branch's version", () => {
      expect(binaryReleasePlan(dispatch)).toEqual({
        shouldBuild: true,
        isDryRun: true,
        version: "0.2.0-beta.1",
        channel: "dev",
        revision: "branch789",
        releaseTag: "",
        imageVersion: "0.2.0-beta.1",
        imageChannel: "beta",
      });
    });

    test("DR-05.8 a run by hand refuses a tag that is not a release tag or not in the repository", () => {
      expect(() =>
        binaryReleasePlan({ ...dispatch, dispatchTag: "0.2.0", dispatchTagCommit: "tag333" }),
      ).toThrow('does not start with "v"');
      expect(() =>
        binaryReleasePlan({ ...dispatch, dispatchTag: "v0.2.0-rc.1", dispatchTagCommit: "tag333" }),
      ).toThrow("is not a release version");
      expect(() => binaryReleasePlan({ ...dispatch, dispatchTag: "v9.9.9" })).toThrow(
        "The repository has no tag v9.9.9 to rebuild.",
      );
    });

    test("DR-05.8 a tag only counts on a run by hand", () => {
      const pullRequestWithTag = {
        ...pullRequest,
        dispatchTag: "v0.2.0",
        dispatchTagCommit: "tag222",
      };
      expect(binaryReleasePlan(pullRequestWithTag).shouldBuild).toBe(false);
    });
  });

  test("DR-05.2 every target runs on its own runner when it builds, and on ubuntu-latest when not", () => {
    expect(buildMatrix(true, true).include).toEqual(
      releaseTargets.map((releaseTarget) => ({ ...releaseTarget, builds: true })),
    );
    const idle = buildMatrix(false, true).include;
    expect(idle.some((entry) => entry.builds)).toBe(false);
    expect(idle.map((entry) => entry.target)).toEqual(
      releaseTargets.map((releaseTarget) => releaseTarget.target),
    );
    expect(new Set(idle.map((entry) => entry.runner))).toEqual(new Set(["ubuntu-latest"]));
  });

  test("DR-05.9 a beta and a pull request build without macOS, a stable and a run by hand with it", () => {
    const hasMacosBuilds = (eventName: string, calledChannel = "") =>
      hasMacosBuildsFor({ eventName, calledChannel });
    expect(hasMacosBuilds("workflow_run", "beta")).toBe(false);
    expect(hasMacosBuilds("pull_request")).toBe(false);
    expect(hasMacosBuilds("workflow_run", "stable")).toBe(true);
    expect(hasMacosBuilds("workflow_dispatch")).toBe(true);
  });

  test("DR-05.9 without macOS builds the two macOS jobs only report, on ubuntu-latest", () => {
    const jobs = buildMatrix(true, false).include;
    expect(jobs.map((entry) => entry.target)).toEqual(
      releaseTargets.map((releaseTarget) => releaseTarget.target),
    );
    expect(jobs.filter((entry) => !entry.builds).map((entry) => [entry.os, entry.runner])).toEqual([
      ["macos", "ubuntu-latest"],
      ["macos", "ubuntu-latest"],
    ]);
    for (const entry of jobs.filter((job) => job.builds)) {
      expect(entry.runner).toBe(releaseTargetNamed(entry.target).runner);
    }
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
    const withoutMacos = valid.archives.filter((record) => record.os !== "macos");
    expect(manifestProblems({ ...valid, archives: withoutMacos })).toEqual([]);
    const stableWithoutMacos = releaseManifest({
      version: "1.4.2",
      channel: "stable",
      releaseDate: "2026-12-17",
      archives: archiveRecords("1.4.2").filter((record) => record.os !== "macos"),
    });
    expect(manifestProblems(stableWithoutMacos)).toEqual([
      "/archives lists x86_64-apple-darwin 0 times instead of once",
      "/archives lists aarch64-apple-darwin 0 times instead of once",
    ]);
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

  test("DR-05.6 a beta's manifest leaves out macOS archives that were not built, and no others", () => {
    const folder = newFolder("manifest-without-macos");
    const version = "0.2.0-beta.3";
    for (const releaseTarget of releaseTargets.filter((candidate) => candidate.os !== "macos")) {
      writeFileSync(join(folder, archiveFileName(version, releaseTarget)), releaseTarget.target);
    }
    const write = () =>
      writeReleaseManifest({ folder, version, channel: "beta", releaseDate: "2026-12-24" });
    const manifest = JSON.parse(readFileSync(write(), "utf8")) as { archives: ArchiveRecord[] };
    expect(manifest.archives.map((record) => record.os)).toEqual(["linux", "linux", "windows"]);

    rmSync(join(folder, archiveFileName(version, releaseTargetNamed("x86_64-pc-windows-msvc"))));
    expect(write).toThrow("has no dbtablesketch-0.2.0-beta.3-x86_64-pc-windows-msvc.zip");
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
    expect(schema.properties.archives.minItems).toBe(
      releaseTargets.filter((releaseTarget) => releaseTarget.os !== "macos").length,
    );
  });
});

describe("checking a release", () => {
  const version = "0.2.0-beta.3";
  const manifest = releaseManifest({
    version,
    channel: "beta",
    releaseDate: "2026-12-17",
    archives: archiveRecords(version),
  });
  const manifestFile: ReleaseAssetFile = {
    file_name: "release-manifest.json",
    size: 900,
    sha256: fakeHash("a"),
  };
  const archiveFiles: ReleaseAssetFile[] = manifest.archives.map((record) => ({
    file_name: record.file_name,
    size: record.size,
    sha256: record.sha256,
  }));
  const sha256Sums = sha256SumsText([...archiveFiles, manifestFile]);
  const sumsFile: ReleaseAssetFile = { file_name: "SHA256SUMS", size: 600, sha256: fakeHash("b") };
  const releaseFiles = [...archiveFiles, manifestFile, sumsFile];

  test("DR-05.6 the verify check passes a release that matches its manifest and SHA256SUMS", () => {
    expect(releaseAssetProblems({ manifest, sha256Sums, files: releaseFiles })).toEqual([]);
  });

  test("DR-05.6 the verify check finds a missing, resized or changed archive", () => {
    const [linux, linuxArm, intelMac] = archiveFiles;
    const missing = releaseFiles.filter((file) => file !== linux);
    expect(releaseAssetProblems({ manifest, sha256Sums, files: missing })).toEqual([
      `${linux?.file_name} is in the manifest but not in the release`,
      `${linux?.file_name} is in SHA256SUMS but not in the release`,
    ]);

    const resized = releaseFiles.map((file) =>
      file === linuxArm ? { ...file, size: file.size + 1 } : file,
    );
    expect(releaseAssetProblems({ manifest, sha256Sums, files: resized })).toEqual([
      `${linuxArm?.file_name} is ${(linuxArm?.size ?? 0) + 1} bytes in the release, the manifest says ${linuxArm?.size}`,
    ]);

    const changed = releaseFiles.map((file) =>
      file === intelMac ? { ...file, sha256: fakeHash("f") } : file,
    );
    expect(releaseAssetProblems({ manifest, sha256Sums, files: changed })).toEqual([
      `${intelMac?.file_name}'s SHA-256 in the release differs from SHA256SUMS`,
    ]);
  });

  test("DR-05.4 the verify check finds an asset SHA256SUMS does not name, an extra asset and a hash the manifest disagrees with", () => {
    const sumsWithoutManifest = sha256SumsText(archiveFiles);
    expect(
      releaseAssetProblems({ manifest, sha256Sums: sumsWithoutManifest, files: releaseFiles }),
    ).toEqual(["release-manifest.json is in the release but not in SHA256SUMS"]);

    const extra: ReleaseAssetFile = { file_name: "notes.txt", size: 5, sha256: fakeHash("e") };
    expect(
      releaseAssetProblems({
        manifest,
        sha256Sums: sha256SumsText([...archiveFiles, manifestFile, extra]),
        files: [...releaseFiles, extra],
      }),
    ).toEqual(["notes.txt is in the release but the manifest does not name it"]);

    const otherHash = structuredClone(manifest);
    otherHash.archives[4]!.sha256 = fakeHash("d");
    expect(releaseAssetProblems({ manifest: otherHash, sha256Sums, files: releaseFiles })).toEqual([
      `${otherHash.archives[4]?.file_name} has another SHA-256 in the manifest than in SHA256SUMS`,
    ]);

    expect(
      releaseAssetProblems({
        manifest,
        sha256Sums: `${sha256Sums}not a checksum line\n`,
        files: releaseFiles,
      }),
    ).toEqual([`SHA256SUMS line 7 does not read as "<sha256>  <file name>"`]);

    expect(
      releaseAssetProblems({ manifest: { version }, sha256Sums, files: releaseFiles })[0],
    ).toStartWith("release-manifest.json /");
  });

  test("DR-05.6 the verify command reads a downloaded folder written by manifest and sums", () => {
    const folder = newFolder("verify");
    for (const releaseTarget of releaseTargets) {
      writeFileSync(
        join(folder, archiveFileName("1.4.2", releaseTarget)),
        `archive for ${releaseTarget.target}`,
      );
    }
    writeReleaseManifest({
      folder,
      version: "1.4.2",
      channel: "stable",
      releaseDate: "2026-12-17",
    });
    writeSha256Sums(folder);
    expect(releaseFolderProblems(folder)).toEqual([]);

    const changedArchive = join(folder, archiveFileName("1.4.2", releaseTargets[0]!));
    writeFileSync(changedArchive, "archive for x86_64-unknown-linux-mus!");
    expect(releaseFolderProblems(folder)).toEqual([
      `${archiveFileName("1.4.2", releaseTargets[0]!)}'s SHA-256 in the release differs from SHA256SUMS`,
    ]);
    rmSync(join(folder, "release-manifest.json"));
    expect(releaseFolderProblems(folder).join("\n")).toContain("release-manifest.json /");
  });

  test("DR-05.6 a dry run's manifest takes the version's own channel", () => {
    expect(manifestChannelFor("dev", "0.0.0")).toBe("stable");
    expect(manifestChannelFor("dev", "0.2.0-beta.3")).toBe("beta");
    expect(manifestChannelFor("beta", "0.2.0-beta.3")).toBe("beta");
    expect(() => manifestChannelFor("edge", "1.4.2")).toThrow("Give --channel beta, stable or dev");
    expect(() => manifestChannelFor(undefined, "1.4.2")).toThrow("Give --channel");
  });
});
