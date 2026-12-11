// What the release workflows decide, as pure functions with no I/O
// (docs/plans/08-releases.md, Workflows; docs/plans/tasks/release-workflows/release-design.md).
// `release.ts` reads the repository and GitHub, then asks these functions what to do.
import { parseVersion, releaseNotes } from "../version";

/** A pull request a release workflow opens. */
export type ReleasePullRequest = { title: string; base: string; head: string };

/** What Prepare release reads before it writes anything (DR-04.4). */
export type ReleaseReadiness = {
  /** The latest CI run's conclusion on the commit, its status while it runs, null without a run. */
  ciConclusion: string | null;
  /** Open release pull requests into develop and open develop into main pull requests. */
  openReleasePullRequestNumbers: number[];
  /** One line per open code scanning alert. */
  codeScanningAlerts: string[];
  /** Why the code scanning alerts could not be read, or null when they were. */
  codeScanningProblem: string | null;
  /** A version in the code that has no tag yet: merged but not published. */
  unpublishedVersion: string | null;
};

/** GitHub's limit on a pull request description, in characters. */
export const pullRequestBodyLimit = 65536;

/** Tags that name a release (`v0.1.0`, `v0.1.0-beta.1`). */
function releaseTagNames(existingTagNames: string[]): string[] {
  return existingTagNames.filter(
    (tagName) => tagName.startsWith("v") && parseVersion(tagName.slice(1)) !== null,
  );
}

/** REL-N for the next release: one more than the number of release tags (D5). */
export function findNextReleaseNumber(existingTagNames: string[]): number {
  return releaseTagNames(existingTagNames).length + 1;
}

/** The pull request Prepare release opens into develop (DR-04.1). */
export function planReleasePullRequest(version: string, releaseNumber: number): ReleasePullRequest {
  if (parseVersion(version) === null) {
    throw new Error(`${version} is not a version`);
  }
  return {
    title: `chore:[REL-${releaseNumber}] release ${version}`,
    base: "develop",
    head: `release/v${version}`,
  };
}

/** Every reason a release may not be prepared now, empty when it may (DR-04.4). */
export function findReleaseBlockers(readiness: ReleaseReadiness): string[] {
  const blockers: string[] = [];
  if (readiness.ciConclusion === null) {
    blockers.push("CI has not run on this commit; a release needs a passing CI run");
  } else if (readiness.ciConclusion !== "success") {
    blockers.push(
      `CI on this commit is ${readiness.ciConclusion}; a release needs a passing CI run`,
    );
  }
  if (readiness.codeScanningProblem !== null) {
    blockers.push(
      `Code scanning alerts could not be read (${readiness.codeScanningProblem}); a release needs proof that none is open`,
    );
  }
  for (const alert of readiness.codeScanningAlerts) {
    blockers.push(`Code scanning alert open: ${alert}`);
  }
  for (const pullRequestNumber of readiness.openReleasePullRequestNumbers) {
    blockers.push(`Release pull request #${pullRequestNumber} is still open`);
  }
  if (readiness.unpublishedVersion !== null) {
    blockers.push(
      `${readiness.unpublishedVersion} is in the code but has no tag yet; publish it before preparing another release`,
    );
  }
  return blockers;
}

/** The version in the code when it was merged but not published, else null. */
export function findUnpublishedVersion(
  versionInCode: string,
  existingTagNames: string[],
): string | null {
  if (versionInCode === "0.0.0") {
    return null;
  }
  return existingTagNames.includes(`v${versionInCode}`) ? null : versionInCode;
}

/**
 * The release notes for a version, word for word from the changelog: `[Unreleased]` for a
 * beta, the dated `[x.y.z]` section for a stable (after `version.ts changelog` dated it).
 */
export function readReleaseBody(changelog: string, version: string): string {
  const parsedVersion = parseVersion(version);
  if (parsedVersion === null) {
    throw new Error(`${version} is not a version`);
  }
  return parsedVersion.beta === null ? releaseNotes(changelog, version) : releaseNotes(changelog);
}

/**
 * Why the notes cannot be a pull request description, or null when they can. The description
 * is the section word for word, so notes past the limit are refused, never cut (D7).
 */
export function releaseBodyProblem(body: string): string | null {
  if (body.trim() === "") {
    return "The release notes are empty; add the changes under [Unreleased] in CHANGELOG.md";
  }
  if (body.length > pullRequestBodyLimit) {
    return `The release notes are ${body.length} characters, past the ${pullRequestBodyLimit} character pull request description limit`;
  }
  return null;
}
