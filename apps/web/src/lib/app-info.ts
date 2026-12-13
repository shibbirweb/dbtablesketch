// The running version and release channel (08-releases.md, In-app version) and the app's mode
// (app-mode.ts), filled in by the build from the workspace version, PUBLIC_APP_CHANNEL and
// PUBLIC_APP_MODE.
import type { AppMode } from "./app-mode";

export const appVersion: string = __APP_VERSION__;
export const appChannel: string = __APP_CHANNEL__;
export const appMode: AppMode = __APP_MODE__;
/** True in the build the `dbtablesketch` binary serves, false in the static build. */
export const isServerMode: boolean = appMode === "server";
export const sourceCodeUrl = "https://github.com/shibbirweb/dbtablesketch";
export const docsUrl = "https://shibbir.me/dbtablesketch/docs/";
