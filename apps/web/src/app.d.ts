// Values the build fills in (vite.config.ts).
declare global {
  const __APP_VERSION__: string;
  const __APP_CHANNEL__: string;
  /** From PUBLIC_APP_MODE: "static" when unset, "server" for the build the binary serves. */
  const __APP_MODE__: "static" | "server";
  /** False for the stable channel and with PUBLIC_DESIGN_PREVIEW=false, true otherwise. */
  const __HAS_DESIGN_PREVIEW__: boolean;
}

export {};
