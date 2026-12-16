// The release images' tags and whether docker.yml's release jobs build and publish them (SV-02.2,
// SV-02.7, docs/plans/08-releases.md, What each channel publishes).
//
//     bun scripts/release/docker-tags.ts tags <version> [--channel beta|stable]
//     bun scripts/release/docker-tags.ts plan   # reads the environment below; writes GITHUB_OUTPUT
//
// `tags` prints the image references for a version, one per line: a beta gets `beta` and
// `X.Y.Z-beta.N`, a stable `latest`, `X`, `X.Y` and `X.Y.Z`. With `--channel` it refuses a version
// of the other channel.
//
// `plan` decides for docker.yml's `changes` job. A call from Publish beta or Publish stable
// (CALLED_CHANNEL set) builds the release version and publishes unless it is a dry run; a call with
// no version has nothing to build. A pull request that changes the release files, and a run by
// hand, build the workspace version as a dry run. Anything else builds nothing. Reads
// CALLED_CHANNEL, CALLED_VERSION, CALLED_REVISION, CALLED_DRY_RUN, EVENT_NAME, RELEASE_FILES_CHANGED
// and COMMIT_SHA.
import { appendFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { formatVersion, parseVersion, workspaceVersion } from "../version";

export const imageName = "ghcr.io/shibbirweb/dbtablesketch";

export type ReleaseChannel = "beta" | "stable";

/** The channel a release version belongs to; throws for anything but `X.Y.Z` or `X.Y.Z-beta.N`. */
export function releaseChannelOf(version: string): ReleaseChannel {
  const parsed = parseVersion(version);
  if (parsed === null || formatVersion(parsed) !== version) {
    throw new Error(`"${version}" is not a release version (X.Y.Z or X.Y.Z-beta.N)`);
  }
  return parsed.beta === null ? "stable" : "beta";
}

/** The tags a release version publishes (08-releases.md, What each channel publishes). */
export function dockerTags(version: string): string[] {
  if (releaseChannelOf(version) === "beta") {
    return ["beta", version];
  }
  const [major, minor] = version.split(".");
  return ["latest", `${major}`, `${major}.${minor}`, version];
}

/** The full image references a release version publishes. */
export function imageReferences(version: string): string[] {
  return dockerTags(version).map((tag) => `${imageName}:${tag}`);
}

/** What docker.yml's release jobs do on this run. */
export type ReleaseImagePlan = {
  shouldBuild: boolean;
  isDryRun: boolean;
  version: string;
  channel: ReleaseChannel | "";
  revision: string;
  isCalled: boolean;
};

/** Where docker.yml runs from, as its `changes` job sees it. */
export type ReleaseRunContext = {
  calledChannel: string;
  calledVersion: string;
  calledRevision: string;
  calledDryRun: string;
  eventName: string;
  releaseFilesChanged: boolean;
  commitSha: string;
  workspaceVersion: string;
};

/** Whether the release jobs build, and whether they publish (only a call that is not a dry run). */
export function releaseImagePlan(context: ReleaseRunContext): ReleaseImagePlan {
  const nothing: ReleaseImagePlan = {
    shouldBuild: false,
    isDryRun: true,
    version: "",
    channel: "",
    revision: "",
    isCalled: context.calledChannel !== "",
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
      isCalled: true,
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
    channel: releaseChannelOf(context.workspaceVersion),
    revision: context.commitSha,
    isCalled: false,
  };
}

function writeOutputs(lines: string[]): void {
  console.log(lines.join("\n"));
  const outputPath = process.env.GITHUB_OUTPUT;
  if (outputPath) {
    appendFileSync(outputPath, `${lines.join("\n")}\n`);
  }
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    args: Bun.argv.slice(2),
    allowPositionals: true,
    options: { channel: { type: "string" } },
  });
  const [command, version] = positionals;
  try {
    if (command === "tags" && version) {
      const channel = releaseChannelOf(version);
      if (values.channel !== undefined && values.channel !== channel) {
        throw new Error(`${version} is a ${channel} version, not ${values.channel}`);
      }
      console.log(imageReferences(version).join("\n"));
    } else if (command === "plan") {
      const cargoToml = readFileSync(join(import.meta.dir, "..", "..", "Cargo.toml"), "utf8");
      const plan = releaseImagePlan({
        calledChannel: process.env.CALLED_CHANNEL ?? "",
        calledVersion: process.env.CALLED_VERSION ?? "",
        calledRevision: process.env.CALLED_REVISION ?? "",
        calledDryRun: process.env.CALLED_DRY_RUN ?? "",
        eventName: process.env.EVENT_NAME ?? "",
        releaseFilesChanged: process.env.RELEASE_FILES_CHANGED === "true",
        commitSha: process.env.COMMIT_SHA ?? "",
        workspaceVersion: workspaceVersion(cargoToml),
      });
      writeOutputs([
        `should_build=${plan.shouldBuild}`,
        `is_dry_run=${plan.isDryRun}`,
        `version=${plan.version}`,
        `channel=${plan.channel}`,
        `revision=${plan.revision}`,
        `is_called=${plan.isCalled}`,
      ]);
    } else {
      console.error(
        "Usage: bun scripts/release/docker-tags.ts (tags <version> [--channel beta|stable] | plan)",
      );
      process.exit(2);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
