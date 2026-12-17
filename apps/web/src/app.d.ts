// Values the build fills in (vite.config.ts).
declare global {
  const __APP_VERSION__: string;
  const __APP_CHANNEL__: string;
  /** From PUBLIC_APP_MODE: "static" when unset, "server" for the build the binary serves. */
  const __APP_MODE__: "static" | "server";
  /** From PUBLIC_APP_COMMIT, else `git rev-parse HEAD`; empty when neither is known. */
  const __APP_COMMIT__: string;
  /** From PUBLIC_APP_RELEASE_TAG, else HEAD's `v<version>` tag; empty for any other build. */
  const __APP_RELEASE_TAG__: string;
  /** False for the stable channel and with PUBLIC_DESIGN_PREVIEW=false, true otherwise. */
  const __HAS_DESIGN_PREVIEW__: boolean;
}

export {};
