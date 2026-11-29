// The version script (docs/plans/08-releases.md). The workspace Cargo.toml version is the
// source of truth; this script keeps every copy in sync, works out the next version from the
// `v*` tags and the commit prefixes, and prepares CHANGELOG.md. Nobody types a version.
//
//     bun scripts/version.ts show
//     bun scripts/version.ts check
//     bun scripts/version.ts next <beta|patch|minor|major|stable>
//     bun scripts/version.ts bump <beta|patch|minor|major|stable>
//     bun scripts/version.ts changelog [version] [--date YYYY-MM-DD]
//     bun scripts/version.ts notes [version]
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// Versions

export type Version = {
  major: number;
  minor: number;
  patch: number;
  beta: number | null;
};

const versionPattern = /^(\d+)\.(\d+)\.(\d+)(?:-beta\.(\d+))?$/;

export function parseVersion(text: string): Version | null {
  const match = versionPattern.exec(text.trim().replace(/^v/, ""));
  if (!match) {
    return null;
  }
  const [, major = "0", minor = "0", patch = "0", beta] = match;
  return {
    major: Number(major),
    minor: Number(minor),
    patch: Number(patch),
    beta: beta === undefined ? null : Number(beta),
  };
}

export function formatVersion(version: Version): string {
  const core = `${version.major}.${version.minor}.${version.patch}`;
  return version.beta === null ? core : `${core}-beta.${version.beta}`;
}

/** SemVer order: a beta comes before the stable of the same number. */
export function compareVersions(left: Version, right: Version): number {
  for (const key of ["major", "minor", "patch"] as const) {
    if (left[key] !== right[key]) {
      return left[key] - right[key];
    }
  }
  if (left.beta === right.beta) {
    return 0;
  }
  if (left.beta === null) {
    return 1;
  }
  if (right.beta === null) {
    return -1;
  }
  return left.beta - right.beta;
}

/** The newest version among the tags; `0.0.0` when there is none yet. */
export function latestTagged(tags: string[]): { version: Version; tag: string | null } {
  let latest: { version: Version; tag: string | null } = {
    version: { major: 0, minor: 0, patch: 0, beta: null },
    tag: null,
  };
  for (const tag of tags) {
    const version = parseVersion(tag);
    if (tag.startsWith("v") && version && compareVersions(version, latest.version) > 0) {
      latest = { version, tag };
    }
  }
  return latest;
}

// Bumps

export type Bump = "beta" | "patch" | "minor" | "major" | "stable";
export const bumps: Bump[] = ["beta", "patch", "minor", "major", "stable"];

export type Change = "breaking" | "feature" | "fix" | "none";

/** The largest change the commit subjects call for: `feat!`/`fix!`, then `feat`, then `fix`. */
export function changeFrom(subjects: string[]): Change {
  let change: Change = "none";
  for (const subject of subjects) {
    if (/^(?:feat|fix)!:/.test(subject)) {
      return "breaking";
    }
    if (/^feat:/.test(subject)) {
      change = "feature";
    } else if (/^fix:/.test(subject) && change === "none") {
      change = "fix";
    }
  }
  return change;
}

export class BumpRefused extends Error {}

const nextMajor = (from: Version): Version => ({
  major: from.major + 1,
  minor: 0,
  patch: 0,
  beta: 1,
});
const nextMinor = (from: Version): Version => ({
  ...from,
  minor: from.minor + 1,
  patch: 0,
  beta: 1,
});
const nextPatch = (from: Version): Version => ({ ...from, patch: from.patch + 1, beta: 1 });

/**
 * The version a bump makes, following the bump table in 08-releases.md. `current` is the
 * newest tagged version (0.0.0 without tags) and `change` what the commits since its tag call
 * for. Throws BumpRefused for the refused cells.
 */
export function nextVersion(current: Version, bump: Bump, change: Change): Version {
  const fromBeta = current.beta !== null;
  if (bump === "beta" && change === "none") {
    throw new BumpRefused(
      "no feat: or fix: commit since the last tag, so there is nothing to release",
    );
  }
  if (fromBeta) {
    switch (bump) {
      case "beta":
        return { ...current, beta: (current.beta ?? 0) + 1 };
      case "major":
        return nextMajor(current);
      case "stable":
        if (change !== "none") {
          throw new BumpRefused(
            "feat: or fix: commits landed after the beta; publish another beta first",
          );
        }
        return { ...current, beta: null };
      default:
        throw new BumpRefused(`${bump} is refused while ${formatVersion(current)} is in beta`);
    }
  }
  switch (bump) {
    case "beta":
      if (change === "breaking") {
        return nextMajor(current);
      }
      return change === "feature" ? nextMinor(current) : nextPatch(current);
    case "patch":
      return nextPatch(current);
    case "minor":
      return nextMinor(current);
    case "major":
      return nextMajor(current);
    case "stable":
      throw new BumpRefused("there is no beta to finish; every stable goes through a beta");
  }
}

// Version copies

export type RepoFile = { path: string; content: string };

/** The `[workspace.package] version` of the root Cargo.toml. */
export function workspaceVersion(cargoToml: string): string {
  const parsed = Bun.TOML.parse(cargoToml) as { workspace?: { package?: { version?: string } } };
  const version = parsed.workspace?.package?.version;
  if (!version) {
    throw new Error("Cargo.toml has no [workspace.package] version");
  }
  return version;
}

/** A crate's version in Cargo.lock, read as TOML. */
export function lockVersion(cargoLock: string, crateName: string): string | null {
  const parsed = Bun.TOML.parse(cargoLock) as { package?: { name?: string; version?: string }[] };
  return parsed.package?.find((entry) => entry.name === crateName)?.version ?? null;
}

/** Cargo.lock with one crate's version changed, line by line (no pattern built from input). */
export function withLockVersion(cargoLock: string, crateName: string, version: string): string {
  const lines = cargoLock.split("\n");
  const nameLine = lines.indexOf(`name = "${crateName}"`);
  if (nameLine >= 0 && lines[nameLine + 1]?.startsWith("version = ")) {
    lines[nameLine + 1] = `version = "${version}"`;
  }
  return lines.join("\n");
}

/** Every place that holds a version, with the version it holds (null when it inherits). */
export function versionCopies(
  files: RepoFile[],
  crateNames: string[],
): { where: string; version: string | null }[] {
  const copies: { where: string; version: string | null }[] = [];
  for (const file of files) {
    if (file.path.endsWith("package.json")) {
      const manifest = JSON.parse(file.content) as { version?: string };
      copies.push({ where: file.path, version: manifest.version ?? "(missing)" });
    } else if (file.path === "Cargo.lock") {
      for (const name of crateNames) {
        const version = lockVersion(file.content, name);
        copies.push({ where: `Cargo.lock (${name})`, version: version ?? "(missing)" });
      }
    } else if (file.path.endsWith("Cargo.toml") && file.path !== "Cargo.toml") {
      const parsed = Bun.TOML.parse(file.content) as { package?: { version?: unknown } };
      const version = parsed.package?.version;
      copies.push({ where: file.path, version: typeof version === "string" ? version : null });
    }
  }
  return copies;
}

/** Copies that disagree with the workspace version. Crates that inherit it are fine. */
export function versionProblems(
  files: RepoFile[],
  crateNames: string[],
  expected: string,
): string[] {
  return versionCopies(files, crateNames)
    .filter((copy) => copy.version !== null && copy.version !== expected)
    .map((copy) => `${copy.where}: ${copy.version} (expected ${expected})`);
}

/** The files with every version copy set to `version`. */
export function withVersion(files: RepoFile[], crateNames: string[], version: string): RepoFile[] {
  return files.map((file) => {
    let content = file.content;
    if (file.path === "Cargo.toml") {
      content = content.replace(
        /(\[workspace\.package\][^[]*?\nversion = ")[^"]*(")/,
        `$1${version}$2`,
      );
    } else if (file.path === "Cargo.lock") {
      for (const name of crateNames) {
        content = withLockVersion(content, name, version);
      }
    } else if (file.path.endsWith("Cargo.toml")) {
      content = content.replace(/(\[package\][^[]*?\nversion = ")[^"]*(")/, `$1${version}$2`);
    } else if (file.path.endsWith("package.json")) {
      content = content.replace(/^( {2}"version": ")[^"]*(")/m, `$1${version}$2`);
    }
    return { ...file, content };
  });
}

// Changelog

const unreleasedHeading = /^## \[Unreleased\][^\n]*$/m;

/**
 * The body of the `## [label]` section (label `Unreleased` or a version), without its heading
 * and surrounding blank lines. Headings are matched as plain text, never as a regular
 * expression built from input.
 */
export function sectionBody(changelog: string, label: string): string | null {
  const lines = changelog.split("\n");
  const start = lines.findIndex((line) => line.startsWith(`## [${label}]`));
  if (start < 0) {
    return null;
  }
  const after = lines.slice(start + 1);
  const next = after.findIndex((line) => line.startsWith("## "));
  return (next < 0 ? after : after.slice(0, next))
    .join("\n")
    .replace(/^\n+/, "")
    .replace(/\s+$/, "");
}

/** `[Unreleased]` or the given version's section, exactly as written. */
export function releaseNotes(changelog: string, version?: string): string {
  const body = sectionBody(changelog, version ?? "Unreleased");
  if (body === null) {
    throw new Error(`CHANGELOG.md has no ${version ? `[${version}]` : "[Unreleased]"} section`);
  }
  return body;
}

/** Whether `[Unreleased]` lists no change at all (headings alone do not count). */
export function unreleasedIsEmpty(changelog: string): boolean {
  return !/^\s*[-*] \S/m.test(sectionBody(changelog, "Unreleased") ?? "");
}

/**
 * The changelog prepared for a release. A beta needs a non-empty `[Unreleased]` and changes
 * nothing; a stable turns `[Unreleased]` into `## [x.y.z] - date` under a new empty one.
 */
export function preparedChangelog(changelog: string, version: string, date: string): string {
  const parsed = parseVersion(version);
  if (!parsed) {
    throw new Error(`${version} is not a version`);
  }
  if (!unreleasedHeading.test(changelog)) {
    throw new Error("CHANGELOG.md has no [Unreleased] section");
  }
  if (parsed.beta !== null) {
    if (unreleasedIsEmpty(changelog)) {
      throw new BumpRefused("[Unreleased] is empty; a beta needs release notes");
    }
    return changelog;
  }
  return changelog.replace(unreleasedHeading, `## [Unreleased]\n\n## [${version}] - ${date}`);
}

// Command line

const root = join(import.meta.dir, "..");

function git(args: string[]): string {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${result.stderr}`);
  }
  return result.stdout;
}

function crateFolders(): string[] {
  const crates = join(root, "crates");
  return existsSync(crates) ? readdirSync(crates).map((name) => `crates/${name}`) : [];
}

function versionFiles(): RepoFile[] {
  const paths = ["Cargo.toml", "Cargo.lock", "package.json"];
  paths.push(...crateFolders().map((folder) => `${folder}/Cargo.toml`));
  for (const group of ["apps", "packages"]) {
    if (existsSync(join(root, group))) {
      paths.push(...readdirSync(join(root, group)).map((name) => `${group}/${name}/package.json`));
    }
  }
  paths.push("website/package.json");
  return paths
    .filter((path) => existsSync(join(root, path)))
    .map((path) => ({ path, content: readFileSync(join(root, path), "utf8") }));
}

function crateNames(files: RepoFile[]): string[] {
  return files
    .filter((file) => file.path.startsWith("crates/") && file.path.endsWith("Cargo.toml"))
    .map((file) => (Bun.TOML.parse(file.content) as { package?: { name?: string } }).package?.name)
    .filter((name): name is string => typeof name === "string");
}

function computeNext(bump: Bump): string {
  const tags = git(["tag", "--list", "v*"]).split("\n").filter(Boolean);
  const latest = latestTagged(tags);
  const range = latest.tag ? [`${latest.tag}..HEAD`] : ["HEAD"];
  const subjects = git(["log", "--format=%s", ...range])
    .split("\n")
    .filter(Boolean);
  return formatVersion(nextVersion(latest.version, bump, changeFrom(subjects)));
}

function parseBump(value: string | undefined): Bump {
  if (!value || !bumps.includes(value as Bump)) {
    throw new Error(`Give a bump: ${bumps.join(", ")}`);
  }
  return value as Bump;
}

function main(args: string[]): void {
  const [command, ...rest] = args;
  const files = versionFiles();
  const current = workspaceVersion(files.find((file) => file.path === "Cargo.toml")?.content ?? "");
  const changelogPath = join(root, "CHANGELOG.md");
  switch (command) {
    case "show":
      console.log(current);
      return;
    case "check": {
      const problems = versionProblems(files, crateNames(files), current);
      if (problems.length > 0) {
        console.error(`Version copies differ from ${current}:\n${problems.join("\n")}`);
        process.exit(1);
      }
      console.log(`Every version copy is ${current}.`);
      return;
    }
    case "next":
      console.log(computeNext(parseBump(rest[0])));
      return;
    case "bump": {
      const next = computeNext(parseBump(rest[0]));
      for (const file of withVersion(files, crateNames(files), next)) {
        writeFileSync(join(root, file.path), file.content);
      }
      console.log(next);
      return;
    }
    case "changelog": {
      const dateIndex = rest.indexOf("--date");
      const date = dateIndex >= 0 ? rest[dateIndex + 1] : new Date().toISOString().slice(0, 10);
      const positional = rest.filter(
        (_, index) => dateIndex < 0 || (index !== dateIndex && index !== dateIndex + 1),
      );
      const version = positional[0] ?? current;
      const before = readFileSync(changelogPath, "utf8");
      const after = preparedChangelog(before, version, date ?? "");
      if (after !== before) {
        writeFileSync(changelogPath, after);
      }
      console.log(
        after === before
          ? `[Unreleased] is ready for ${version}.`
          : `Dated [${version}] in CHANGELOG.md.`,
      );
      return;
    }
    case "notes":
      console.log(releaseNotes(readFileSync(changelogPath, "utf8"), rest[0]));
      return;
    default:
      throw new Error(
        "Commands: show, check, next <bump>, bump <bump>, changelog [version], notes [version]",
      );
  }
}

if (import.meta.main) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error((error as Error).message);
    process.exit(1);
  }
}
