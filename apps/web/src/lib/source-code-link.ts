// The source of the running version (SV-09.1, decision D2 of the source-code-link plan). The
// server answers the same rule for server mode (`RunningBuild::source_code_link` in
// `crates/dbtablesketch-server/src/features/update_check/build.rs`), with the same test cases.

/** The repository the source links point into. */
export const repositoryUrl = "https://github.com/shibbirweb/dbtablesketch";

/** The build values the link comes from: all four are filled in by the build (vite.config.ts). */
export type SourceBuild = {
  version: string;
  channel: string;
  /** The full commit hash the build was made from, empty when unknown. */
  commit: string;
  /** The release tag on the build's commit (`v<version>`), empty for any other build. */
  releaseTag: string;
};

const fullCommitHash = /^[0-9a-f]{40}$/;

/**
 * The release tag's tree for a stable or beta build made from its own release tag, the commit's
 * tree for any other build with a known commit, and the repository itself when the commit is
 * unknown (a build outside git, or the image's `unknown`).
 */
export function sourceCodeLinkFor(build: SourceBuild): string {
  const versionTag = `v${build.version}`;
  const isReleaseChannel = build.channel === "stable" || build.channel === "beta";
  if (isReleaseChannel && build.releaseTag === versionTag) {
    return `${repositoryUrl}/tree/${versionTag}`;
  }
  if (fullCommitHash.test(build.commit)) {
    return `${repositoryUrl}/tree/${build.commit}`;
  }
  return repositoryUrl;
}
