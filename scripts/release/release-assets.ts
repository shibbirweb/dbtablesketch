// What the release workflow decides about its files (DR-05, docs/plans/08-releases.md, What each
// channel publishes): the five server targets with their runners, each archive's name, packing an
// archive, the SHA256SUMS text, the release-manifest.json and the check that a tag matches the
// repository's version.
//
//     bun scripts/release/release-assets.ts targets
//     bun scripts/release/release-assets.ts plan   # reads the environment below; writes GITHUB_OUTPUT
//     bun scripts/release/release-assets.ts check-tag <tag> [--revision <commit>]
//     bun scripts/release/release-assets.ts pack <target> <binary> <out-folder> --version <version>
//     bun scripts/release/release-assets.ts sums <folder>
//     bun scripts/release/release-assets.ts manifest <folder> --version <version> --channel <beta|stable|dev> --date <YYYY-MM-DD>
//     bun scripts/release/release-assets.ts verify <folder>
//
// `targets` prints the build matrix (`{ "include": [...] }`) and writes it as `matrix` to
// GITHUB_OUTPUT when that is set. `plan` decides for release.yml's `changes` job whether the
// five builds run and with what: a call from Publish beta (without the macOS targets) or Publish
// stable (CALLED_CHANNEL set) builds its version, publishing unless it is a dry run, and a call with no version builds
// nothing; a run by hand for an existing tag (DISPATCH_TAG) rebuilds that tag from its commit and
// replaces its release's assets (DR-05.8); a run by hand without a tag and a pull request that
// changes release.yml or its scripts (without the macOS targets) build the workspace version as a
// `dev` dry run; anything else
// builds nothing, and its matrix runs every target's no-op job on ubuntu-latest so no pull request
// waits for a macOS or Windows runner (D7). It also gives the version docker.yml builds the images
// for (D12). It reads CALLED_CHANNEL, CALLED_VERSION, CALLED_REVISION, CALLED_DRY_RUN, EVENT_NAME,
// DISPATCH_TAG, RELEASE_FILES_CHANGED and COMMIT_SHA. `check-tag` exits 1 when the tag is not `v` plus the root
// Cargo.toml's version, read at `--revision` when given (the release commit, never checked out in
// the `changes` job, D14). `pack` writes `dbtablesketch-<version>-<target>.tar.gz` (`.zip` for
// Windows) with the binary, LICENSE and README.md at its top and prints its path. `sums` writes
// SHA256SUMS for every other file in the folder, so the workflow writes the manifest first.
// `manifest` writes release-manifest.json for the five archives in the folder, checked against
// `schemas/release-manifest.schema.json` before it is written; its channel is the version's own on a
// dry run (`--channel dev`, D9). `verify` reads a folder of assets downloaded from a release and
// exits 1 listing every archive the manifest names that is missing, resized or changed, and every
// asset SHA256SUMS does not name.
import { spawnSync } from "node:child_process";
import {
  appendFileSync,
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

import Ajv2020, { type ValidateFunction } from "ajv/dist/2020";
import addFormats from "ajv-formats";

import { formatVersion, parseVersion, workspaceVersion } from "../version";
import { imageName, type ReleaseChannel, releaseChannelOf } from "./docker-tags";

const repositoryRoot = join(import.meta.dir, "..", "..");

// Targets

export type ReleaseTarget = {
  target: string;
  os: "linux" | "macos" | "windows";
  architecture: "x86_64" | "aarch64";
  runner: string;
  archiveFormat: "tar.gz" | "zip";
  binaryName: string;
};

/** The five server targets (DR-05.1), each built on a runner of its own OS and architecture (D1, D4). */
export const releaseTargets: readonly ReleaseTarget[] = [
  {
    target: "x86_64-unknown-linux-musl",
    os: "linux",
    architecture: "x86_64",
    runner: "ubuntu-24.04",
    archiveFormat: "tar.gz",
    binaryName: "dbtablesketch",
  },
  {
    target: "aarch64-unknown-linux-musl",
    os: "linux",
    architecture: "aarch64",
    runner: "ubuntu-24.04-arm",
    archiveFormat: "tar.gz",
    binaryName: "dbtablesketch",
  },
  {
    target: "x86_64-apple-darwin",
    os: "macos",
    architecture: "x86_64",
    runner: "macos-15-intel",
    archiveFormat: "tar.gz",
    binaryName: "dbtablesketch",
  },
  {
    target: "aarch64-apple-darwin",
    os: "macos",
    architecture: "aarch64",
    runner: "macos-15",
    archiveFormat: "tar.gz",
    binaryName: "dbtablesketch",
  },
  {
    target: "x86_64-pc-windows-msvc",
    os: "windows",
    architecture: "x86_64",
    runner: "windows-2025",
    archiveFormat: "zip",
    binaryName: "dbtablesketch.exe",
  },
];

/** The release target with this triple; throws for any other. */
export function releaseTargetNamed(targetTriple: string): ReleaseTarget {
  const releaseTarget = releaseTargets.find((candidate) => candidate.target === targetTriple);
  if (!releaseTarget) {
    throw new Error(
      `"${targetTriple}" is not a release target (${releaseTargets.map((candidate) => candidate.target).join(", ")})`,
    );
  }
  return releaseTarget;
}

/** `dbtablesketch-<version>-<target>.tar.gz`, or `.zip` for Windows (DR-05.1). */
export function archiveFileName(version: string, releaseTarget: ReleaseTarget): string {
  releaseChannelOf(version);
  return `dbtablesketch-${version}-${releaseTarget.target}.${releaseTarget.archiveFormat}`;
}

// The plan

/** What release.yml's build jobs do on this run (DR-05.3, DR-05.7, DR-05.8, DR-05.9). */
export type BinaryReleasePlan = {
  shouldBuild: boolean;
  isDryRun: boolean;
  version: string;
  channel: ReleaseChannel | "dev";
  revision: string;
  releaseTag: string;
  /** The version docker.yml builds the release images for; empty when it builds none (D12). */
  imageVersion: string;
  /** The channel docker.yml is called with: the image version's own, or the plan's when it builds none. */
  imageChannel: ReleaseChannel | "dev";
};

/** Where release.yml runs from, as its `changes` job sees it. */
export type BinaryReleaseRunContext = {
  calledChannel: string;
  calledVersion: string;
  calledRevision: string;
  calledDryRun: string;
  eventName: string;
  /** A run by hand's `tag` input; empty for a dry run of the branch's own version. */
  dispatchTag: string;
  /** The commit `dispatchTag` points at, or empty when the repository has no such tag. */
  dispatchTagCommit: string;
  releaseFilesChanged: boolean;
  commitSha: string;
  workspaceVersion: string;
};

/**
 * Whether the five targets build, and whether a release publishes them: a call that is not a dry
 * run, or a run by hand for an existing tag, which rebuilds it and replaces its assets (DR-05.8).
 */
export function binaryReleasePlan(context: BinaryReleaseRunContext): BinaryReleasePlan {
  const nothing: BinaryReleasePlan = {
    shouldBuild: false,
    isDryRun: true,
    version: "",
    channel: "dev",
    revision: "",
    releaseTag: "",
    imageVersion: "",
    imageChannel: "dev",
  };
  if (context.calledChannel !== "") {
    if (context.calledVersion === "") {
      return nothing;
    }
    const channel = releaseChannelOf(context.calledVersion);
    if (channel !== context.calledChannel) {
      throw new Error(
        `${context.calledVersion} is a ${channel} version, but the ${context.calledChannel} channel called`,
      );
    }
    return {
      shouldBuild: true,
      isDryRun: context.calledDryRun !== "false",
      version: context.calledVersion,
      channel,
      revision: context.calledRevision || context.commitSha,
      releaseTag: `v${context.calledVersion}`,
      imageVersion: context.calledVersion,
      imageChannel: channel,
    };
  }
  if (context.eventName === "workflow_dispatch" && context.dispatchTag !== "") {
    const problem = releaseTagProblem(context.dispatchTag);
    if (problem !== null) {
      throw new Error(problem);
    }
    if (context.dispatchTagCommit === "") {
      throw new Error(`The repository has no tag ${context.dispatchTag} to rebuild.`);
    }
    const version = context.dispatchTag.slice(1);
    const channel = releaseChannelOf(version);
    // The images are not rebuilt: pushing an older tag's images again would move its channel tags back.
    return {
      shouldBuild: true,
      isDryRun: false,
      version,
      channel,
      revision: context.dispatchTagCommit,
      releaseTag: context.dispatchTag,
      imageVersion: "",
      imageChannel: channel,
    };
  }
  const isDryRunBuild =
    context.eventName === "workflow_dispatch" ||
    (context.eventName === "pull_request" && context.releaseFilesChanged);
  if (!isDryRunBuild) {
    return nothing;
  }
  return {
    shouldBuild: true,
    isDryRun: true,
    version: context.workspaceVersion,
    channel: "dev",
    revision: context.commitSha,
    releaseTag: "",
    imageVersion: context.workspaceVersion,
    imageChannel: releaseChannelOf(context.workspaceVersion),
  };
}

/**
 * Whether a run builds the two macOS targets. A beta and a pull request do without them, since
 * GitHub is often short of Macs and nothing may wait for one (owner, 2026-12-24); a stable release
 * always has them, and so has a run by hand, which adds them to a beta once a Mac is free.
 */
export function hasMacosBuildsFor(run: { eventName: string; calledChannel: string }): boolean {
  return run.eventName !== "pull_request" && run.calledChannel !== "beta";
}

/** Whether a release may come without this target's archive: a beta without the macOS ones. */
function canBeLeftOut(releaseTarget: ReleaseTarget, channel: ReleaseChannel): boolean {
  return channel === "beta" && releaseTarget.os === "macos";
}

/** The runner a target's job takes when nothing builds: every no-op job runs here (D7). */
export const noBuildRunner = "ubuntu-latest";

/** A target's job in the build matrix: with `builds` false it only reports, on `noBuildRunner`. */
export type ReleaseBuildJob = ReleaseTarget & { builds: boolean };

/**
 * The build matrix: the five targets on their own runners, or on `ubuntu-latest` when nothing
 * builds (D7), and the macOS ones there too on a run without macOS builds (`hasMacosBuildsFor`).
 */
export function buildMatrix(
  shouldBuild: boolean,
  hasMacosBuilds: boolean,
): { include: ReleaseBuildJob[] } {
  return {
    include: releaseTargets.map((releaseTarget) => {
      const builds = shouldBuild && (hasMacosBuilds || releaseTarget.os !== "macos");
      return { ...releaseTarget, runner: builds ? releaseTarget.runner : noBuildRunner, builds };
    }),
  };
}

// The tag

/** Why a tag is not a release tag (vX.Y.Z or vX.Y.Z-beta.N), or null when it is. */
export function releaseTagProblem(tag: string): string | null {
  if (!tag.startsWith("v")) {
    return `The tag "${tag}" does not start with "v"; release tags are v<version>.`;
  }
  const version = tag.slice(1);
  const parsed = parseVersion(version);
  if (parsed === null || formatVersion(parsed) !== version) {
    return `The tag "${tag}" is not a release version (vX.Y.Z or vX.Y.Z-beta.N).`;
  }
  return null;
}

/** Why a tag cannot be released from a repository at this version, or null when it can (DR-05.3). */
export function tagVersionProblem(tag: string, repositoryVersion: string): string | null {
  const problem = releaseTagProblem(tag);
  if (problem !== null) {
    return problem;
  }
  if (tag !== `v${repositoryVersion}`) {
    return `The tag ${tag} differs from the repository's version ${repositoryVersion} (expected v${repositoryVersion}).`;
  }
  return null;
}

// Checksums

export type ArchiveRecord = {
  file_name: string;
  size: number;
  sha256: string;
  target: string;
  os: ReleaseTarget["os"];
  architecture: ReleaseTarget["architecture"];
};

/** The text `sha256sum -c` reads: `<sha256>  <file name>` per file, sorted by name (DR-05.4). */
export function sha256SumsText(files: { file_name: string; sha256: string }[]): string {
  const sorted = [...files].sort((left, right) =>
    left.file_name < right.file_name ? -1 : left.file_name > right.file_name ? 1 : 0,
  );
  return sorted.map((file) => `${file.sha256}  ${file.file_name}\n`).join("");
}

/** The SHA-256 of a file's bytes, as 64 lowercase hex characters. */
export function sha256OfFile(filePath: string): string {
  const hasher = new Bun.CryptoHasher("sha256");
  hasher.update(readFileSync(filePath));
  return hasher.digest("hex");
}

// The manifest

export type ReleaseManifest = {
  version: string;
  channel: ReleaseChannel;
  release_date: string;
  docker_image: string;
  archives: ArchiveRecord[];
};

/** The Docker image a channel's manifest names: `beta` for a beta, `latest` for a stable (SV-02.2). */
export function dockerImageFor(channel: ReleaseChannel): string {
  return `${imageName}:${channel === "beta" ? "beta" : "latest"}`;
}

/** The release-manifest.json content (DR-05.6, D3); throws when the channel is not the version's. */
export function releaseManifest({
  version,
  channel,
  releaseDate,
  archives,
}: {
  version: string;
  channel: ReleaseChannel;
  releaseDate: string;
  archives: ArchiveRecord[];
}): ReleaseManifest {
  const versionChannel = releaseChannelOf(version);
  if (versionChannel !== channel) {
    throw new Error(`${version} is a ${versionChannel} version, not ${channel}`);
  }
  return {
    version,
    channel,
    release_date: releaseDate,
    docker_image: dockerImageFor(channel),
    archives,
  };
}

let manifestValidator: ValidateFunction | null = null;

function validateManifestSchema(): ValidateFunction {
  if (manifestValidator === null) {
    const ajv = new Ajv2020({ allErrors: true });
    addFormats(ajv);
    const schema = JSON.parse(
      readFileSync(join(import.meta.dir, "schemas", "release-manifest.schema.json"), "utf8"),
    ) as object;
    manifestValidator = ajv.compile(schema);
  }
  return manifestValidator;
}

/** What is wrong with a manifest: its JSON schema first, then names, channel and image that disagree. */
export function manifestProblems(manifest: unknown): string[] {
  const validate = validateManifestSchema();
  if (!validate(manifest)) {
    return (validate.errors ?? []).map(
      (error) => `${error.instancePath || "/"} ${error.message ?? "is invalid"}`,
    );
  }
  const checked = manifest as ReleaseManifest;
  const problems: string[] = [];
  const versionChannel = releaseChannelOf(checked.version);
  if (checked.channel !== versionChannel) {
    problems.push(`/channel ${checked.channel} differs from the version's ${versionChannel}`);
  }
  if (checked.docker_image !== dockerImageFor(checked.channel)) {
    problems.push(
      `/docker_image ${checked.docker_image} is not ${dockerImageFor(checked.channel)}`,
    );
  }
  for (const releaseTarget of releaseTargets) {
    const records = checked.archives.filter((record) => record.target === releaseTarget.target);
    if (records.length === 0 && canBeLeftOut(releaseTarget, checked.channel)) {
      continue;
    }
    if (records.length !== 1) {
      problems.push(
        `/archives lists ${releaseTarget.target} ${records.length} times instead of once`,
      );
      continue;
    }
    const [record] = records;
    const expectedName = archiveFileName(checked.version, releaseTarget);
    if (record?.file_name !== expectedName) {
      problems.push(
        `/archives ${releaseTarget.target} is named ${record?.file_name}, not ${expectedName}`,
      );
    }
    if (record?.os !== releaseTarget.os || record.architecture !== releaseTarget.architecture) {
      problems.push(
        `/archives ${releaseTarget.target} says ${record?.os} ${record?.architecture}, not ${releaseTarget.os} ${releaseTarget.architecture}`,
      );
    }
  }
  return problems;
}

// Packing

/** The command that packs the staged entries into an archive of the target's format. */
export function archiveCommand({
  archiveFormat,
  archivePath,
  stagingFolder,
  entryNames,
  platform,
}: {
  archiveFormat: ReleaseTarget["archiveFormat"];
  archivePath: string;
  stagingFolder: string;
  entryNames: string[];
  platform: NodeJS.Platform;
}): { command: string; args: string[] } {
  if (archiveFormat === "tar.gz") {
    return { command: "tar", args: ["-czf", archivePath, "-C", stagingFolder, ...entryNames] };
  }
  // A zip comes from bsdtar, which picks the format from the name with -a: Windows' own
  // tar.exe (not the GNU tar of Git Bash, which writes no zip) and macOS' tar.
  const command =
    platform === "win32"
      ? join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe")
      : "tar";
  return { command, args: ["-a", "-c", "-f", archivePath, "-C", stagingFolder, ...entryNames] };
}

/** Packs the binary, LICENSE and README.md into the target's archive in the out folder; returns its path. */
export function packArchive({
  releaseTarget,
  binaryPath,
  outFolder,
  version,
  licensePath = join(repositoryRoot, "LICENSE"),
  readmePath = join(repositoryRoot, "README.md"),
}: {
  releaseTarget: ReleaseTarget;
  binaryPath: string;
  outFolder: string;
  version: string;
  licensePath?: string;
  readmePath?: string;
}): string {
  const archivePath = resolve(outFolder, archiveFileName(version, releaseTarget));
  const stagingFolder = mkdtempSync(join(tmpdir(), "dbtablesketch-pack-"));
  try {
    const stagedBinary = join(stagingFolder, releaseTarget.binaryName);
    copyFileSync(binaryPath, stagedBinary);
    if (releaseTarget.os !== "windows") {
      chmodSync(stagedBinary, 0o755);
    }
    copyFileSync(licensePath, join(stagingFolder, "LICENSE"));
    copyFileSync(readmePath, join(stagingFolder, "README.md"));
    mkdirSync(outFolder, { recursive: true });
    rmSync(archivePath, { force: true });
    const { command, args } = archiveCommand({
      archiveFormat: releaseTarget.archiveFormat,
      archivePath,
      stagingFolder,
      entryNames: [releaseTarget.binaryName, "LICENSE", "README.md"],
      platform: process.platform,
    });
    // COPYFILE_DISABLE keeps macOS' tar from adding ._ metadata entries.
    const result = spawnSync(command, args, {
      encoding: "utf8",
      env: { ...process.env, COPYFILE_DISABLE: "1" },
    });
    if (result.status !== 0) {
      throw new Error(
        `${command} ${args.join(" ")} failed: ${result.stderr || result.error?.message}`,
      );
    }
    return archivePath;
  } finally {
    rmSync(stagingFolder, { recursive: true, force: true });
  }
}

// Files in a release folder

export const sumsFileName = "SHA256SUMS";
export const manifestFileName = "release-manifest.json";

/** Writes SHA256SUMS for every other file in the folder; returns its path. */
export function writeSha256Sums(folder: string): string {
  const files = readdirSync(folder)
    .filter((name) => name !== sumsFileName && statSync(join(folder, name)).isFile())
    .map((name) => ({ file_name: name, sha256: sha256OfFile(join(folder, name)) }));
  if (files.length === 0) {
    throw new Error(`${folder} has no file to list in ${sumsFileName}`);
  }
  const sumsPath = join(folder, sumsFileName);
  writeFileSync(sumsPath, sha256SumsText(files));
  return sumsPath;
}

/**
 * The archive records of the targets' archives in the folder; throws when one is missing that the
 * version's channel cannot leave out.
 */
export function archiveRecordsIn(folder: string, version: string): ArchiveRecord[] {
  const channel = releaseChannelOf(version);
  return releaseTargets.flatMap((releaseTarget) => {
    const fileName = archiveFileName(version, releaseTarget);
    const filePath = join(folder, fileName);
    if (!existsSync(filePath)) {
      if (canBeLeftOut(releaseTarget, channel)) {
        return [];
      }
      throw new Error(`${folder} has no ${fileName}`);
    }
    return [
      {
        target: releaseTarget.target,
        os: releaseTarget.os,
        architecture: releaseTarget.architecture,
        file_name: fileName,
        size: statSync(filePath).size,
        sha256: sha256OfFile(filePath),
      },
    ];
  });
}

/** Writes release-manifest.json for the folder's archives once it passes its checks; returns its path. */
export function writeReleaseManifest({
  folder,
  version,
  channel,
  releaseDate,
}: {
  folder: string;
  version: string;
  channel: ReleaseChannel;
  releaseDate: string;
}): string {
  const manifest = releaseManifest({
    version,
    channel,
    releaseDate,
    archives: archiveRecordsIn(folder, version),
  });
  const problems = manifestProblems(manifest);
  if (problems.length > 0) {
    throw new Error(`The manifest fails its checks:\n${problems.join("\n")}`);
  }
  const manifestPath = join(folder, manifestFileName);
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  return manifestPath;
}

// Checking a release

/** One asset downloaded from a release: its name, size and SHA-256. */
export type ReleaseAssetFile = { file_name: string; size: number; sha256: string };

/** The hash SHA256SUMS gives each file name, and the lines that do not read as `<sha256>  <file name>`. */
export function parseSha256Sums(sha256Sums: string): {
  hashes: Map<string, string>;
  problems: string[];
} {
  const hashes = new Map<string, string>();
  const problems: string[] = [];
  sha256Sums.split("\n").forEach((line, index) => {
    if (line === "") {
      return;
    }
    const match = /^([0-9a-f]{64}) {2}(\S.*)$/.exec(line);
    if (match === null) {
      problems.push(`${sumsFileName} line ${index + 1} does not read as "<sha256>  <file name>"`);
      return;
    }
    const [, hash = "", fileName = ""] = match;
    if (hashes.has(fileName)) {
      problems.push(`${sumsFileName} names ${fileName} more than once`);
    }
    hashes.set(fileName, hash);
  });
  return { hashes, problems };
}

/**
 * Everything that differs between the manifest, SHA256SUMS and the assets a release holds (DR-05.4,
 * DR-05.6): every archive the manifest names is in the release with the manifest's size and the
 * hash SHA256SUMS gives, SHA256SUMS names every other asset with its hash, and nothing is missing
 * or extra. An empty list means the release matches.
 */
export function releaseAssetProblems({
  manifest,
  sha256Sums,
  files,
}: {
  manifest: unknown;
  sha256Sums: string;
  files: ReleaseAssetFile[];
}): string[] {
  const problems = manifestProblems(manifest).map((problem) => `${manifestFileName} ${problem}`);
  if (!validateManifestSchema()(manifest)) {
    return problems;
  }
  const checked = manifest as ReleaseManifest;
  const sums = parseSha256Sums(sha256Sums);
  problems.push(...sums.problems);
  const filesByName = new Map(files.map((file) => [file.file_name, file]));

  for (const record of checked.archives) {
    const file = filesByName.get(record.file_name);
    if (file === undefined) {
      problems.push(`${record.file_name} is in the manifest but not in the release`);
    } else if (file.size !== record.size) {
      problems.push(
        `${record.file_name} is ${file.size} bytes in the release, the manifest says ${record.size}`,
      );
    }
    const listedHash = sums.hashes.get(record.file_name);
    if (listedHash === undefined) {
      problems.push(`${record.file_name} is in the manifest but not in ${sumsFileName}`);
    } else if (listedHash !== record.sha256) {
      problems.push(
        `${record.file_name} has another SHA-256 in the manifest than in ${sumsFileName}`,
      );
    }
  }

  const expectedNames = new Set([
    ...checked.archives.map((record) => record.file_name),
    manifestFileName,
    sumsFileName,
  ]);
  for (const name of [manifestFileName, sumsFileName]) {
    if (!filesByName.has(name)) {
      problems.push(`${name} is not in the release`);
    }
  }
  for (const file of files) {
    if (!expectedNames.has(file.file_name)) {
      problems.push(`${file.file_name} is in the release but the manifest does not name it`);
    }
    if (file.file_name === sumsFileName) {
      continue;
    }
    const listedHash = sums.hashes.get(file.file_name);
    if (listedHash === undefined) {
      problems.push(`${file.file_name} is in the release but not in ${sumsFileName}`);
    } else if (listedHash !== file.sha256) {
      problems.push(`${file.file_name}'s SHA-256 in the release differs from ${sumsFileName}`);
    }
  }
  for (const fileName of sums.hashes.keys()) {
    if (!filesByName.has(fileName)) {
      problems.push(`${fileName} is in ${sumsFileName} but not in the release`);
    }
  }
  return problems;
}

/** The release check for a folder of downloaded assets (`verify`). */
export function releaseFolderProblems(folder: string): string[] {
  const files = readdirSync(folder)
    .filter((name) => statSync(join(folder, name)).isFile())
    .map((name) => ({
      file_name: name,
      size: statSync(join(folder, name)).size,
      sha256: sha256OfFile(join(folder, name)),
    }));
  const manifestPath = join(folder, manifestFileName);
  const sumsPath = join(folder, sumsFileName);
  let manifest: unknown = null;
  if (existsSync(manifestPath)) {
    try {
      manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    } catch (error) {
      return [
        `${manifestFileName} is not JSON: ${error instanceof Error ? error.message : String(error)}`,
      ];
    }
  }
  const sha256Sums = existsSync(sumsPath) ? readFileSync(sumsPath, "utf8") : "";
  return releaseAssetProblems({ manifest, sha256Sums, files });
}

// Command line

function writeOutputs(lines: string[]): void {
  console.log(lines.join("\n"));
  const outputPath = process.env.GITHUB_OUTPUT;
  if (outputPath) {
    appendFileSync(outputPath, `${lines.join("\n")}\n`);
  }
}

function requiredOption(value: string | undefined, name: string): string {
  if (value === undefined || value === "") {
    throw new Error(`Give --${name}.`);
  }
  return value;
}

/**
 * The root Cargo.toml at a commit (read with `git show`, so the commit is never checked out and
 * none of its code runs, D14), or in the working tree when no commit is given.
 */
function cargoManifestAt(revision: string | undefined): string {
  if (revision === undefined || revision === "") {
    return readFileSync(join(repositoryRoot, "Cargo.toml"), "utf8");
  }
  if (!/^[0-9a-f]{40}$/.test(revision)) {
    throw new Error(`"${revision}" is not a full commit hash.`);
  }
  const result = spawnSync("git", ["show", `${revision}:Cargo.toml`], {
    cwd: repositoryRoot,
    encoding: "utf8",
  });
  if (result.status !== 0) {
    throw new Error(`Could not read Cargo.toml at ${revision}: ${result.stderr.trim()}`);
  }
  return result.stdout;
}

/** The commit a release tag points at in this checkout, or empty when it has no such tag. */
function tagCommit(tag: string): string {
  const result = spawnSync(
    "git",
    ["rev-parse", "--verify", "--quiet", `refs/tags/${tag}^{commit}`],
    {
      cwd: repositoryRoot,
      encoding: "utf8",
    },
  );
  return result.status === 0 ? result.stdout.trim() : "";
}

/** The manifest's channel: the given one, or on a dry run (`dev`) the version's own (D9). */
export function manifestChannelFor(
  channelOption: string | undefined,
  version: string,
): ReleaseChannel {
  if (channelOption === "dev") {
    return releaseChannelOf(version);
  }
  if (channelOption !== "beta" && channelOption !== "stable") {
    throw new Error(`Give --channel beta, stable or dev, not "${channelOption ?? ""}".`);
  }
  return channelOption;
}

const usage = [
  "Usage: bun scripts/release/release-assets.ts",
  "  targets",
  "  plan",
  "  check-tag <tag> [--revision <commit>]",
  "  pack <target> <binary> <out-folder> --version <version>",
  "  sums <folder>",
  "  manifest <folder> --version <version> --channel <beta|stable|dev> --date <YYYY-MM-DD>",
  "  verify <folder>",
].join("\n");

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    args: Bun.argv.slice(2),
    allowPositionals: true,
    options: {
      version: { type: "string" },
      channel: { type: "string" },
      date: { type: "string" },
      revision: { type: "string" },
    },
  });
  const [command, ...rest] = positionals;
  try {
    if (command === "targets") {
      const matrix = JSON.stringify(buildMatrix(true, true));
      console.log(matrix);
      const outputPath = process.env.GITHUB_OUTPUT;
      if (outputPath) {
        appendFileSync(outputPath, `matrix=${matrix}\n`);
      }
    } else if (command === "plan") {
      const dispatchTag = process.env.DISPATCH_TAG ?? "";
      const hasMacosBuilds = hasMacosBuildsFor({
        eventName: process.env.EVENT_NAME ?? "",
        calledChannel: process.env.CALLED_CHANNEL ?? "",
      });
      const plan = binaryReleasePlan({
        calledChannel: process.env.CALLED_CHANNEL ?? "",
        calledVersion: process.env.CALLED_VERSION ?? "",
        calledRevision: process.env.CALLED_REVISION ?? "",
        calledDryRun: process.env.CALLED_DRY_RUN ?? "",
        eventName: process.env.EVENT_NAME ?? "",
        dispatchTag,
        dispatchTagCommit: releaseTagProblem(dispatchTag) === null ? tagCommit(dispatchTag) : "",
        releaseFilesChanged: process.env.RELEASE_FILES_CHANGED === "true",
        commitSha: process.env.COMMIT_SHA ?? "",
        workspaceVersion: workspaceVersion(
          readFileSync(join(repositoryRoot, "Cargo.toml"), "utf8"),
        ),
      });
      writeOutputs([
        `should_build=${plan.shouldBuild}`,
        `is_dry_run=${plan.isDryRun}`,
        `version=${plan.version}`,
        `channel=${plan.channel}`,
        `revision=${plan.revision}`,
        `release_tag=${plan.releaseTag}`,
        `image_version=${plan.imageVersion}`,
        `image_channel=${plan.imageChannel}`,
        `has_macos_builds=${hasMacosBuilds}`,
        `matrix=${JSON.stringify(buildMatrix(plan.shouldBuild, hasMacosBuilds))}`,
      ]);
    } else if (command === "check-tag" && rest.length === 1) {
      const repositoryVersion = workspaceVersion(cargoManifestAt(values.revision));
      const problem = tagVersionProblem(rest[0] ?? "", repositoryVersion);
      if (problem !== null) {
        throw new Error(problem);
      }
      console.log(`The tag ${rest[0]} matches the repository's version ${repositoryVersion}.`);
    } else if (command === "pack" && rest.length === 3) {
      const [targetTriple = "", binaryPath = "", outFolder = ""] = rest;
      console.log(
        packArchive({
          releaseTarget: releaseTargetNamed(targetTriple),
          binaryPath,
          outFolder,
          version: requiredOption(values.version, "version"),
        }),
      );
    } else if (command === "sums" && rest.length === 1) {
      console.log(writeSha256Sums(rest[0] ?? ""));
    } else if (command === "manifest" && rest.length === 1) {
      const version = requiredOption(values.version, "version");
      console.log(
        writeReleaseManifest({
          folder: rest[0] ?? "",
          version,
          channel: manifestChannelFor(values.channel, version),
          releaseDate: requiredOption(values.date, "date"),
        }),
      );
    } else if (command === "verify" && rest.length === 1) {
      const folder = rest[0] ?? "";
      const problems = releaseFolderProblems(folder);
      if (problems.length > 0) {
        throw new Error(
          `The release does not match its manifest and ${sumsFileName}:\n${problems.join("\n")}`,
        );
      }
      console.log(`Every asset in ${folder} matches ${manifestFileName} and ${sumsFileName}.`);
    } else {
      console.error(usage);
      process.exit(2);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
