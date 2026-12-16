// The running version and release channel (08-releases.md, In-app version) and the app's mode
// (app-mode.ts), filled in by the build from the workspace version, PUBLIC_APP_CHANNEL and
// PUBLIC_APP_MODE, and the commit and release tag the build was made from (source-code-link.ts).
import type { AppMode } from "./app-mode";
import { sourceCodeLinkFor } from "./source-code-link.ts";

export const appVersion: string = __APP_VERSION__;
export const appChannel: string = __APP_CHANNEL__;
export const appMode: AppMode = __APP_MODE__;
/** The full commit hash the build was made from, empty when unknown. */
export const appCommit: string = __APP_COMMIT__;
/** The release tag on the build's commit (`v<version>`), empty for any other build. */
export const appReleaseTag: string = __APP_RELEASE_TAG__;
/** True in the build the `dbtablesketch` binary serves, false in the static build. */
export const isServerMode: boolean = appMode === "server";
/** The source of the running version (SV-09.1). */
export const sourceCodeUrl = sourceCodeLinkFor({
  version: appVersion,
  channel: appChannel,
  commit: appCommit,
  releaseTag: appReleaseTag,
});
export const docsUrl = "https://shibbir.me/dbtablesketch/docs/";
