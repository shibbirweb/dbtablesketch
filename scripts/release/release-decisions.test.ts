import { describe, expect, test } from "bun:test";

import {
  findNextReleaseNumber,
  findReleaseBlockers,
  findUnpublishedVersion,
  planReleasePullRequest,
  pullRequestBodyLimit,
  readReleaseBody,
  releaseBodyProblem,
  type ReleaseReadiness,
} from "./release-decisions";

const changelog = `# Changelog

## [Unreleased]

### Added

- Tables and columns on the canvas.
- DBML code mode.

### Fixed

- Undo after a paste.

## [0.0.1] - 2026-01-01

- First notes.
`;

const unreleasedSection = `### Added

- Tables and columns on the canvas.
- DBML code mode.

### Fixed

- Undo after a paste.`;

const readyToRelease: ReleaseReadiness = {
  ciConclusion: "success",
  openReleasePullRequestNumbers: [],
  codeScanningAlerts: [],
  codeScanningProblem: null,
  unpublishedVersion: null,
};

describe("Prepare release: the pull request", () => {
  test("DR-04.1 bump minor with no tags opens chore:[REL-1] release 0.1.0-beta.1 into develop", () => {
    expect(planReleasePullRequest("0.1.0-beta.1", findNextReleaseNumber([]))).toEqual({
      title: "chore:[REL-1] release 0.1.0-beta.1",
      base: "develop",
      head: "release/v0.1.0-beta.1",
    });
  });

  test("DR-04.1 the release number is one more than the number of release tags", () => {
    expect(findNextReleaseNumber([])).toBe(1);
    expect(findNextReleaseNumber(["v0.1.0-beta.1"])).toBe(2);
    expect(findNextReleaseNumber(["v0.1.0-beta.1", "v0.1.0-beta.2", "v0.1.0"])).toBe(4);
    expect(findNextReleaseNumber(["v0.1.0-beta.1", "vnext", "v1", "nightly"])).toBe(2);
  });

  test("DR-04.1 a stable release pull request names the stable version", () => {
    expect(planReleasePullRequest("0.1.0", 3)).toEqual({
      title: "chore:[REL-3] release 0.1.0",
      base: "develop",
      head: "release/v0.1.0",
    });
    expect(() => planReleasePullRequest("next", 1)).toThrow("next is not a version");
  });

  test("DR-04.1 a beta's description is the [Unreleased] section word for word", () => {
    expect(readReleaseBody(changelog, "0.1.0-beta.1")).toBe(unreleasedSection);
  });

  test("DR-04.1 a stable's description is its dated section word for word", () => {
    const dated = changelog.replace(
      "## [Unreleased]",
      "## [Unreleased]\n\n## [0.1.0] - 2026-12-11",
    );
    expect(readReleaseBody(dated, "0.1.0")).toBe(unreleasedSection);
    expect(() => readReleaseBody(changelog, "0.2.0")).toThrow("no [0.2.0] section");
  });

  test("DR-04.1 notes past the pull request description limit are refused, never cut", () => {
    expect(releaseBodyProblem(unreleasedSection)).toBeNull();
    expect(releaseBodyProblem("x".repeat(pullRequestBodyLimit))).toBeNull();
    expect(releaseBodyProblem("x".repeat(pullRequestBodyLimit + 1))).toBe(
      "The release notes are 65537 characters, past the 65536 character pull request description limit",
    );
  });

  test("DR-04.1 empty notes are refused", () => {
    expect(releaseBodyProblem("")).toContain("The release notes are empty");
    expect(releaseBodyProblem(" \n\n")).toContain("The release notes are empty");
  });
});

describe("Prepare release: refusals", () => {
  test("DR-04.4 CI passed, no alert and no release in progress: nothing blocks", () => {
    expect(findReleaseBlockers(readyToRelease)).toEqual([]);
  });

  test("DR-04.4 CI that failed, was cancelled, is still running or never ran refuses", () => {
    for (const ciConclusion of ["failure", "cancelled", "timed_out", "in_progress", "queued"]) {
      expect(findReleaseBlockers({ ...readyToRelease, ciConclusion })).toEqual([
        `CI on this commit is ${ciConclusion}; a release needs a passing CI run`,
      ]);
    }
    expect(findReleaseBlockers({ ...readyToRelease, ciConclusion: null })).toEqual([
      "CI has not run on this commit; a release needs a passing CI run",
    ]);
  });

  test("DR-04.4 an open code scanning alert refuses", () => {
    expect(
      findReleaseBlockers({
        ...readyToRelease,
        codeScanningAlerts: ["#7 js/xss (high) in apps/web/src/main.ts"],
      }),
    ).toEqual(["Code scanning alert open: #7 js/xss (high) in apps/web/src/main.ts"]);
  });

  test("DR-04.4 code scanning alerts that cannot be read refuse (fails closed)", () => {
    expect(
      findReleaseBlockers({
        ...readyToRelease,
        codeScanningProblem:
          "GitHub answered 403 for /code-scanning/alerts: Resource not accessible",
      }),
    ).toEqual([
      "Code scanning alerts could not be read (GitHub answered 403 for /code-scanning/alerts: Resource not accessible); a release needs proof that none is open",
    ]);
  });

  test("DR-04.4 a release in progress refuses: an open release pull request or an untagged version", () => {
    expect(
      findReleaseBlockers({
        ...readyToRelease,
        openReleasePullRequestNumbers: [612],
        unpublishedVersion: "0.1.0-beta.1",
      }),
    ).toEqual([
      "Release pull request #612 is still open",
      "0.1.0-beta.1 is in the code but has no tag yet; publish it before preparing another release",
    ]);
  });

  test("DR-04.4 every blocker is listed at once", () => {
    expect(
      findReleaseBlockers({
        ciConclusion: "failure",
        openReleasePullRequestNumbers: [1, 2],
        codeScanningAlerts: ["#3 rule (low) in a.ts"],
        codeScanningProblem: null,
        unpublishedVersion: null,
      }),
    ).toHaveLength(4);
  });

  test("DR-04.4 a merged version without its tag is a release in progress", () => {
    expect(findUnpublishedVersion("0.0.0", [])).toBeNull();
    expect(findUnpublishedVersion("0.1.0-beta.1", [])).toBe("0.1.0-beta.1");
    expect(findUnpublishedVersion("0.1.0-beta.1", ["v0.1.0-beta.1"])).toBeNull();
    expect(findUnpublishedVersion("0.1.0", ["v0.1.0-beta.1"])).toBe("0.1.0");
  });
});
