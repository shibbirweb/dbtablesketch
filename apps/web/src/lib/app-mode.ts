// The app's mode (decision D10): `static` for the browser-only build (GitHub Pages), `server` for
// the build the `dbtablesketch` binary serves. The build reads it from PUBLIC_APP_MODE
// (vite.config.ts) and fills in `__APP_MODE__`, which `app-info.ts` exports as `appMode`.

export const appModes = ["static", "server"] as const;

export type AppMode = (typeof appModes)[number];

/**
 * The mode a build setting names: `static` when it is unset or empty, else `static` or `server`.
 * Any other value throws, so a typo stops the build instead of building the wrong mode.
 */
export function appModeFromBuildSetting(buildSetting: string | undefined): AppMode {
  if (buildSetting === undefined || buildSetting === "") {
    return "static";
  }
  const mode = appModes.find((knownMode) => knownMode === buildSetting);
  if (mode === undefined) {
    throw new Error(
      `PUBLIC_APP_MODE is "${buildSetting}": set it to ${appModes.map((knownMode) => `"${knownMode}"`).join(" or ")}, or leave it unset for "static"`,
    );
  }
  return mode;
}
