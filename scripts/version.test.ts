import { describe, expect, test } from "bun:test";

import {
  type Bump,
  BumpRefused,
  type Change,
  changeFrom,
  compareVersions,
  formatVersion,
  latestTagged,
  nextVersion,
  parseVersion,
  preparedChangelog,
  releaseNotes,
  type RepoFile,
  unreleasedIsEmpty,
  versionProblems,
  withVersion,
  workspaceVersion,
} from "./version";

const stable = parseVersion("0.3.1")!;
const beta = parseVersion("0.4.0-beta.2")!;

function next(from: string, bump: Bump, change: Change): string {
  return formatVersion(nextVersion(parseVersion(from)!, bump, change));
}

describe("versions", () => {
  test("parse, format and order", () => {
    expect(formatVersion(parseVersion("v1.2.3-beta.4")!)).toBe("1.2.3-beta.4");
    expect(parseVersion("1.2")).toBeNull();
    expect(compareVersions(parseVersion("0.4.0-beta.2")!, parseVersion("0.4.0")!)).toBeLessThan(0);
    expect(
      compareVersions(parseVersion("0.4.0-beta.10")!, parseVersion("0.4.0-beta.9")!),
    ).toBeGreaterThan(0);
  });

  test("the newest tag wins, whatever order the tags come in", () => {
    expect(latestTagged(["v0.2.0", "v0.4.0-beta.1", "v0.3.1", "not-a-version"]).tag).toBe(
      "v0.4.0-beta.1",
    );
    expect(latestTagged(["v0.4.0-beta.1", "v0.4.0"]).tag).toBe("v0.4.0");
  });

  test("commit prefixes decide the change", () => {
    expect(changeFrom(["docs:[#1] a", "chore:[#2] b"])).toBe("none");
    expect(changeFrom(["fix:[#1] a", "docs:[#2] b"])).toBe("fix");
    expect(changeFrom(["fix:[#1] a", "feat:[#2] b"])).toBe("feature");
    expect(changeFrom(["feat:[#2] b", "fix!:[#3] c"])).toBe("breaking");
    expect(changeFrom(["feat!:[#4] d"])).toBe("breaking");
  });
});

describe("bump table (08-releases.md)", () => {
  test("DR-03.2 beta from stable with only fix: is the next patch beta", () => {
    expect(next("0.3.1", "beta", "fix")).toBe("0.3.2-beta.1");
  });

  test("DR-03.2 beta from stable with any feat: is the next minor beta", () => {
    expect(next("0.3.1", "beta", "feature")).toBe("0.4.0-beta.1");
  });

  test("DR-03.2 beta from stable with feat!: or fix!: is the next major beta", () => {
    expect(next("0.3.1", "beta", "breaking")).toBe("1.0.0-beta.1");
  });

  test("DR-03.2 beta from beta adds one to the beta number", () => {
    expect(next("0.4.0-beta.2", "beta", "fix")).toBe("0.4.0-beta.3");
    expect(next("0.4.0-beta.2", "beta", "breaking")).toBe("0.4.0-beta.3");
  });

  test("DR-03.2 patch from stable, refused from beta", () => {
    expect(next("0.3.1", "patch", "fix")).toBe("0.3.2-beta.1");
    expect(() => nextVersion(beta, "patch", "fix")).toThrow(BumpRefused);
  });

  test("DR-03.2 minor from stable, refused from beta", () => {
    expect(next("0.3.1", "minor", "fix")).toBe("0.4.0-beta.1");
    expect(() => nextVersion(beta, "minor", "feature")).toThrow(BumpRefused);
  });

  test("DR-03.2 major from stable and from beta", () => {
    expect(next("0.3.1", "major", "fix")).toBe("1.0.0-beta.1");
    expect(next("0.4.0-beta.2", "major", "fix")).toBe("1.0.0-beta.1");
  });

  test("DR-03.2 stable refused from stable (no beta to finish)", () => {
    expect(() => nextVersion(stable, "stable", "fix")).toThrow(BumpRefused);
  });

  test("DR-03.2 stable from beta only when nothing untried landed on top", () => {
    expect(next("0.4.0-beta.2", "stable", "none")).toBe("0.4.0");
    expect(() => nextVersion(beta, "stable", "fix")).toThrow(BumpRefused);
  });

  test("DR-03.2 edge case: no tag yet counts as stable 0.0.0, so the first minor is 0.1.0-beta.1", () => {
    const { version, tag } = latestTagged([]);
    expect(tag).toBeNull();
    expect(formatVersion(nextVersion(version, "minor", "none"))).toBe("0.1.0-beta.1");
  });

  test("DR-03.2 edge case: beta is refused with no feat: or fix: since the last tag", () => {
    expect(() => nextVersion(stable, "beta", "none")).toThrow(BumpRefused);
    expect(() => nextVersion(beta, "beta", "none")).toThrow(BumpRefused);
  });
});

const cargoToml =
  '[workspace]\nmembers = ["crates/*"]\n\n[workspace.package]\nversion = "0.2.0"\nedition = "2024"\n';
const cargoLock = 'version = 4\n\n[[package]]\nname = "dbtablesketch-core"\nversion = "0.2.0"\n';
const files: RepoFile[] = [
  { path: "Cargo.toml", content: cargoToml },
  { path: "Cargo.lock", content: cargoLock },
  {
    path: "crates/dbtablesketch-core/Cargo.toml",
    content: '[package]\nname = "dbtablesketch-core"\nversion.workspace = true\n',
  },
  {
    path: "package.json",
    content: '{\n  "name": "dbtablesketch",\n  "version": "0.2.0",\n  "private": true\n}\n',
  },
  { path: "apps/web/package.json", content: '{\n  "name": "web",\n  "version": "0.2.0"\n}\n' },
];
const crates = ["dbtablesketch-core"];

describe("version copies", () => {
  test("DR-03.1 check passes when every copy matches the workspace version", () => {
    expect(workspaceVersion(cargoToml)).toBe("0.2.0");
    expect(versionProblems(files, crates, "0.2.0")).toEqual([]);
  });

  test("DR-03.1 check fails when a package.json differs", () => {
    const changed = files.map((file) =>
      file.path === "apps/web/package.json"
        ? { ...file, content: file.content.replace("0.2.0", "0.1.9") }
        : file,
    );
    expect(versionProblems(changed, crates, "0.2.0")).toEqual([
      "apps/web/package.json: 0.1.9 (expected 0.2.0)",
    ]);
  });

  test("DR-03.1 check fails when Cargo.lock or a crate with its own version differs", () => {
    const changed = files.map((file) => {
      if (file.path === "Cargo.lock") {
        return { ...file, content: file.content.replace('version = "0.2.0"', 'version = "0.1.0"') };
      }
      if (file.path.startsWith("crates/")) {
        return { ...file, content: '[package]\nname = "dbtablesketch-core"\nversion = "0.3.0"\n' };
      }
      return file;
    });
    expect(versionProblems(changed, crates, "0.2.0")).toEqual([
      "Cargo.lock (dbtablesketch-core): 0.1.0 (expected 0.2.0)",
      "crates/dbtablesketch-core/Cargo.toml: 0.3.0 (expected 0.2.0)",
    ]);
  });

  test("bump writes the new version into every copy and nothing else", () => {
    const bumped = withVersion(files, crates, "0.3.0-beta.1");
    expect(workspaceVersion(bumped[0]!.content)).toBe("0.3.0-beta.1");
    expect(versionProblems(bumped, crates, "0.3.0-beta.1")).toEqual([]);
    expect(bumped[0]!.content).toContain('edition = "2024"');
    expect(bumped[1]!.content.startsWith("version = 4\n")).toBe(true);
  });
});

const changelog = `# Changelog

Intro text.

## [Unreleased]

### Added

- Table groups.

## [0.3.0] - 2026-10-01

### Fixed

- Rename keeps relationships.
`;

describe("changelog", () => {
  test("DR-03.3 a beta is refused while [Unreleased] is empty", () => {
    const empty = changelog.replace("### Added\n\n- Table groups.\n", "### Added\n");
    expect(unreleasedIsEmpty(empty)).toBe(true);
    expect(() => preparedChangelog(empty, "0.4.0-beta.1", "2026-11-29")).toThrow(BumpRefused);
  });

  test("DR-03.3 a beta with release notes leaves the changelog as it is", () => {
    expect(preparedChangelog(changelog, "0.4.0-beta.1", "2026-11-29")).toBe(changelog);
  });

  test("DR-03.3 a stable dates [Unreleased] and adds a new empty one above", () => {
    const prepared = preparedChangelog(changelog, "0.4.0", "2026-11-29");
    expect(prepared).toContain(
      "## [Unreleased]\n\n## [0.4.0] - 2026-11-29\n\n### Added\n\n- Table groups.",
    );
    expect(unreleasedIsEmpty(prepared)).toBe(true);
    expect(releaseNotes(prepared, "0.3.0")).toBe("### Fixed\n\n- Rename keeps relationships.");
  });

  test("DR-03.4 notes prints [Unreleased] exactly as written", () => {
    expect(releaseNotes(changelog)).toBe("### Added\n\n- Table groups.");
  });

  test("DR-03.4 notes prints a given version's section exactly as written", () => {
    expect(releaseNotes(changelog, "0.3.0")).toBe("### Fixed\n\n- Rename keeps relationships.");
    expect(() => releaseNotes(changelog, "9.9.9")).toThrow();
  });

  test("DR-03.4 the version argument is plain text, never a pattern", () => {
    expect(() => releaseNotes(changelog, "0.3.")).toThrow();
    expect(() => releaseNotes(changelog, ".*")).toThrow();
    expect(() => releaseNotes(changelog, "0\\.3\\.0")).toThrow();
  });
});
