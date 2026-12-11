// The command line the release workflows call (docs/plans/08-releases.md, Workflows).
//
//     bun scripts/release/release.ts readiness                     (GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_SHA)
//     bun scripts/release/release.ts release-number
//     bun scripts/release/release.ts release-body <version>
//     bun scripts/release/release.ts release-pull-request <version>
//     bun scripts/release/release.ts publish-trigger              (GITHUB_EVENT_NAME, CI_CONCLUSION, CI_EVENT)
//     bun scripts/release/release.ts decide beta-publish|stable-promote|stable-publish
//     bun scripts/release/release.ts code-scanning <branch>        (GITHUB_TOKEN, GITHUB_REPOSITORY)
//     bun scripts/release/release.ts check-release-body <version> <published-body-file>
//     bun scripts/release/release.ts promote-pull-request <version>
//
// The decisions live in `release-decisions.ts`; this file only reads git, the files and GitHub.
import { spawnSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { workspaceVersion } from "../version";
import {
  fetchCiConclusion,
  fetchCodeScanningAlerts,
  fetchOpenReleasePullRequestNumbers,
} from "./github-api";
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
  type PublicationWorkflow,
  publicationWorkflows,
  readReleaseBody,
  releaseBodyProblem,
} from "./release-decisions";

const root = join(import.meta.dir, "..", "..");
const releaseBranchName = "develop";

class ReleaseRefused extends Error {}

function readTagNames(): string[] {
  const result = spawnSync("git", ["tag", "--list", "v*"], { cwd: root, encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(`git tag --list failed: ${result.stderr}`);
  }
  return result.stdout.split("\n").filter(Boolean);
}

function readRepositoryFile(path: string): string {
  return readFileSync(join(root, path), "utf8");
}

function requireVersionArgument(version: string | undefined): string {
  if (!version) {
    throw new Error("Give a version, for example 0.1.0-beta.1");
  }
  return version;
}

/** Writes `name=value` lines for the step's outputs when run in a workflow. */
function writeStepOutputs(outputs: Record<string, string>): void {
  const outputPath = process.env.GITHUB_OUTPUT;
  if (!outputPath) {
    return;
  }
  const lines = Object.entries(outputs).map(([name, value]) => `${name}=${value}\n`);
  appendFileSync(outputPath, lines.join(""));
}

async function checkReadiness(): Promise<void> {
  const commitSha = process.env.GITHUB_SHA ?? "";
  if (commitSha === "") {
    throw new Error("GITHUB_SHA is not set");
  }
  const [ciConclusion, openReleasePullRequestNumbers, codeScanning] = await Promise.all([
    fetchCiConclusion(commitSha),
    fetchOpenReleasePullRequestNumbers(),
    fetchCodeScanningAlerts(releaseBranchName),
  ]);
  const blockers = findReleaseBlockers({
    ciConclusion,
    openReleasePullRequestNumbers,
    codeScanningAlerts: codeScanning.alerts,
    codeScanningProblem: codeScanning.problem,
    unpublishedVersion: findUnpublishedVersion(
      workspaceVersion(readRepositoryFile("Cargo.toml")),
      readTagNames(),
    ),
  });
  if (blockers.length > 0) {
    throw new ReleaseRefused(
      `The release is refused:\n${blockers.map((blocker) => `- ${blocker}`).join("\n")}`,
    );
  }
  console.log(
    `Ready to release ${commitSha}: CI passed, no code scanning alert is open on ${releaseBranchName}, no release is in progress.`,
  );
}

function printReleasePullRequest(version: string): void {
  const problem = releaseBodyProblem(readReleaseBody(readRepositoryFile("CHANGELOG.md"), version));
  if (problem !== null) {
    throw new ReleaseRefused(`The release is refused: ${problem}`);
  }
  const releasePullRequest = planReleasePullRequest(version, findNextReleaseNumber(readTagNames()));
  writeStepOutputs(releasePullRequest);
  console.log(JSON.stringify(releasePullRequest));
}

function printPublishTrigger(): void {
  const publishRun = decidePublishRun({
    eventName: process.env.GITHUB_EVENT_NAME ?? "",
    ciConclusion: process.env.CI_CONCLUSION ?? "",
    ciEvent: process.env.CI_EVENT ?? "",
  });
  writeStepOutputs({ is_publish: String(publishRun.isPublish) });
  console.log(publishRun.reason);
}

function requirePublicationWorkflow(workflowName: string | undefined): PublicationWorkflow {
  const publicationWorkflow = publicationWorkflows.find((workflow) => workflow === workflowName);
  if (publicationWorkflow === undefined) {
    throw new Error(`Choose a workflow: ${publicationWorkflows.join(", ")}`);
  }
  return publicationWorkflow;
}

function printPublicationDecision(publicationWorkflow: PublicationWorkflow): void {
  const decision = decidePublication(
    publicationWorkflow,
    workspaceVersion(readRepositoryFile("Cargo.toml")),
    readTagNames(),
  );
  writeStepOutputs(
    decision.shouldAct
      ? { should_act: "true", version: decision.version, tag_name: decision.tagName }
      : { should_act: "false", version: "", tag_name: "" },
  );
  console.log(JSON.stringify(decision));
}

async function checkCodeScanning(branchName: string | undefined): Promise<void> {
  if (!branchName) {
    throw new Error("Give a branch, for example develop");
  }
  const codeScanning = await fetchCodeScanningAlerts(branchName);
  const blockers = findCodeScanningBlockers(codeScanning.alerts, codeScanning.problem);
  if (blockers.length > 0) {
    throw new ReleaseRefused(
      `The release is refused:\n${blockers.map((blocker) => `- ${blocker}`).join("\n")}`,
    );
  }
  console.log(`No code scanning alert is open on ${branchName}.`);
}

function checkReleaseBody(version: string, publishedBodyPath: string | undefined): void {
  if (!publishedBodyPath) {
    throw new Error("Give the file holding the published release body");
  }
  const differences = findReleaseBodyDifferences(
    readReleaseBody(readRepositoryFile("CHANGELOG.md"), version),
    readFileSync(publishedBodyPath, "utf8"),
  );
  if (differences.length > 0) {
    throw new ReleaseRefused(
      `The published body of ${version} is not its changelog section word for word:\n${differences.map((difference) => `- ${difference}`).join("\n")}`,
    );
  }
  console.log(`The published body of ${version} is its changelog section word for word.`);
}

function printPromotePullRequest(version: string): void {
  const promotePullRequest = planPromotePullRequest(version, findNextReleaseNumber(readTagNames()));
  writeStepOutputs(promotePullRequest);
  console.log(JSON.stringify(promotePullRequest));
}

async function main(args: string[]): Promise<void> {
  const [command, ...rest] = args;
  switch (command) {
    case "readiness":
      await checkReadiness();
      return;
    case "release-number":
      console.log(findNextReleaseNumber(readTagNames()));
      return;
    case "release-body":
      console.log(
        readReleaseBody(readRepositoryFile("CHANGELOG.md"), requireVersionArgument(rest[0])),
      );
      return;
    case "release-pull-request":
      printReleasePullRequest(requireVersionArgument(rest[0]));
      return;
    case "publish-trigger":
      printPublishTrigger();
      return;
    case "decide":
      printPublicationDecision(requirePublicationWorkflow(rest[0]));
      return;
    case "code-scanning":
      await checkCodeScanning(rest[0]);
      return;
    case "check-release-body":
      checkReleaseBody(requireVersionArgument(rest[0]), rest[1]);
      return;
    case "promote-pull-request":
      printPromotePullRequest(requireVersionArgument(rest[0]));
      return;
    default:
      throw new Error(
        "Commands: readiness, release-number, release-body <version>, release-pull-request <version>, publish-trigger, decide <workflow>, code-scanning <branch>, check-release-body <version> <file>, promote-pull-request <version>",
      );
  }
}

if (import.meta.main) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    const message = (error as Error).message;
    console.error(error instanceof ReleaseRefused ? message : `release.ts: ${message}`);
    if (process.env.GITHUB_ACTIONS === "true") {
      console.log(`::error::${message.split("\n")[0]}`);
    }
    process.exit(1);
  }
}
