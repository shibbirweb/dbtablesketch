import { describe, expect, test } from "bun:test";

import {
  decidePublication,
  decidePublishRun,
  findCodeScanningBlockers,
  findNextReleaseNumber,
  findReleaseBlockers,
  findReleaseBodyDifferences,
  findUnpublishedVersion,
  planPromotePullRequest,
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

describe("Publish beta: the pre-release", () => {
  test("DR-04.2 a merged beta version without its tag is published as v0.1.0-beta.1", () => {
    expect(decidePublication("beta-publish", "0.1.0-beta.1", [])).toEqual({
      shouldAct: true,
      version: "0.1.0-beta.1",
      tagName: "v0.1.0-beta.1",
    });
  });

  test("DR-04.2 nothing is published for 0.0.0, a stable version or a beta already tagged", () => {
    expect(decidePublication("beta-publish", "0.0.0", [])).toEqual({
      shouldAct: false,
      reason: "No release has been prepared yet; run Prepare release",
    });
    expect(decidePublication("beta-publish", "0.1.0", [])).toEqual({
      shouldAct: false,
      reason: "0.1.0 is a stable version; beta-publish leaves it alone",
    });
    expect(decidePublication("beta-publish", "0.1.0-beta.1", ["v0.1.0-beta.1"])).toEqual({
      shouldAct: false,
      reason: "v0.1.0-beta.1 is already published",
    });
    expect(decidePublication("beta-publish", "next", [])).toEqual({
      shouldAct: false,
      reason: "next is not a version",
    });
  });

  test("DR-04.2 the pre-release body is the [Unreleased] section word for word", () => {
    const releaseBody = readReleaseBody(changelog, "0.1.0-beta.1");
    expect(releaseBody).toBe(unreleasedSection);
    expect(findReleaseBodyDifferences(releaseBody, `${unreleasedSection}\n`)).toEqual([]);
  });

  test("DR-04.2 a published body that differs from the section is reported line by line", () => {
    const publishedBody = unreleasedSection.replace("- DBML code mode.", "- DBML code.");
    expect(findReleaseBodyDifferences(unreleasedSection, publishedBody)).toEqual([
      'line 4: expected "- DBML code mode.", published "- DBML code."',
    ]);
    expect(findReleaseBodyDifferences(unreleasedSection, "### Added")).toHaveLength(7);
    expect(
      findReleaseBodyDifferences(unreleasedSection, `${unreleasedSection}\n\n- Extra line.`),
    ).toEqual([
      'line 9: expected "(no line)", published ""',
      'line 10: expected "(no line)", published "- Extra line."',
    ]);
  });

  test("DR-04.2 line ends and trailing spaces are not differences", () => {
    const publishedBody = `${unreleasedSection.replaceAll("\n", "  \r\n")}\r\n\r\n`;
    expect(findReleaseBodyDifferences(unreleasedSection, publishedBody)).toEqual([]);
  });
});

describe("Promote stable and Publish stable", () => {
  test("DR-04.3 an untagged stable version on develop is promoted, and on main published", () => {
    for (const publicationWorkflow of ["stable-promote", "stable-publish"] as const) {
      expect(decidePublication(publicationWorkflow, "0.1.0", ["v0.1.0-beta.1"])).toEqual({
        shouldAct: true,
        version: "0.1.0",
        tagName: "v0.1.0",
      });
    }
  });

  test("DR-04.3 the stable workflows leave 0.0.0, betas and tagged stables alone", () => {
    for (const publicationWorkflow of ["stable-promote", "stable-publish"] as const) {
      expect(decidePublication(publicationWorkflow, "0.0.0", []).shouldAct).toBe(false);
      expect(decidePublication(publicationWorkflow, "0.1.0-beta.1", [])).toEqual({
        shouldAct: false,
        reason: `0.1.0-beta.1 is a beta version; ${publicationWorkflow} leaves it alone`,
      });
      expect(decidePublication(publicationWorkflow, "0.1.0", ["v0.1.0"])).toEqual({
        shouldAct: false,
        reason: "v0.1.0 is already published",
      });
    }
  });

  test("DR-04.3 the promote pull request goes from develop into main", () => {
    expect(planPromotePullRequest("0.1.0", 4)).toEqual({
      title: "chore:[REL-4] promote 0.1.0 to main",
      base: "main",
      head: "develop",
    });
    expect(() => planPromotePullRequest("0.1.0-beta.2", 4)).toThrow(
      "0.1.0-beta.2 is a beta; only a stable version is promoted to main",
    );
    expect(() => planPromotePullRequest("next", 4)).toThrow("next is not a version");
  });

  test("DR-04.3 a run by hand is a dry run: it never publishes or opens a pull request", () => {
    expect(
      decidePublishRun({ eventName: "workflow_dispatch", ciConclusion: "", ciEvent: "" }),
    ).toEqual({
      isPublish: false,
      reason: "Dry run: started by workflow_dispatch, so nothing is published",
    });
  });
});

describe("Publish workflows: refusals", () => {
  test("DR-04.4 only a CI run that passed on a push publishes", () => {
    expect(
      decidePublishRun({ eventName: "workflow_run", ciConclusion: "success", ciEvent: "push" }),
    ).toEqual({ isPublish: true, reason: "CI passed on a push" });
  });

  test("DR-04.4 CI that failed, was cancelled or timed out never publishes", () => {
    for (const ciConclusion of ["failure", "cancelled", "timed_out", "skipped", ""]) {
      expect(
        decidePublishRun({ eventName: "workflow_run", ciConclusion, ciEvent: "push" }).isPublish,
      ).toBe(false);
    }
    expect(
      decidePublishRun({ eventName: "workflow_run", ciConclusion: "failure", ciEvent: "push" })
        .reason,
    ).toBe("CI on this commit is failure; nothing is published until CI passes");
  });

  test("DR-04.4 CI that passed on a pull request does not publish", () => {
    expect(
      decidePublishRun({
        eventName: "workflow_run",
        ciConclusion: "success",
        ciEvent: "pull_request",
      }),
    ).toEqual({
      isPublish: false,
      reason: "CI ran for pull_request, not a push; nothing is published",
    });
  });

  test("DR-04.4 an open code scanning alert, or alerts that cannot be read, hold the publish back", () => {
    expect(findCodeScanningBlockers([], null)).toEqual([]);
    expect(findCodeScanningBlockers(["#7 js/xss (high) in apps/web/src/main.ts"], null)).toEqual([
      "Code scanning alert open: #7 js/xss (high) in apps/web/src/main.ts",
    ]);
    expect(findCodeScanningBlockers([], "GitHub answered 500 for /code-scanning/alerts")).toEqual([
      "Code scanning alerts could not be read (GitHub answered 500 for /code-scanning/alerts); a release needs proof that none is open",
    ]);
  });
});
