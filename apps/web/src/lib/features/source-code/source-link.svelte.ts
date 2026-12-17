// The source link every page shows (SV-09, decision D1 of the source-code-link plan): the static
// build links the source its own build values name (`sourceCodeUrl`, SV-09.1) as a plain constant;
// server mode starts with that link and then takes the server's `source_url` from
// `GET /api/instance/public`, which is `DBTABLESKETCH_SOURCE_URL` when the admin set it (SV-09.3).
// One module-level instance, so the dashboard, the account pages and Help > About read the same
// link and a page load asks the server once. The auth client loads only in server mode, so the
// static build carries none of it.
import { isServerMode, sourceCodeUrl } from "#lib/app-info.ts";
import type { PublicInstance } from "#lib/server-api/auth-client.ts";

/** Reads the server's public answer; null in the static build, which has no server. */
export type PublicInstanceReader = (() => Promise<PublicInstance>) | null;

export class SourceLink {
  /** The link to show now: the build's own until the server answers its link. */
  url = $state("");

  readonly #readPublicInstance: PublicInstanceReader;
  #hasAskedServer = false;

  constructor(buildSourceUrl: string, readPublicInstance: PublicInstanceReader) {
    this.url = buildSourceUrl;
    this.#readPublicInstance = readPublicInstance;
  }

  /**
   * Asks the server for its link, once; later calls do nothing. A failed request, or an answer
   * without a web address, keeps the build's link.
   */
  async askServer(): Promise<void> {
    if (this.#readPublicInstance === null || this.#hasAskedServer) {
      return;
    }
    this.#hasAskedServer = true;
    try {
      const { sourceUrl } = await this.#readPublicInstance();
      if (sourceUrl !== null) {
        this.url = sourceUrl;
      }
    } catch {
      // The build's link stays: it still names the source this build was made from.
    }
  }
}

/** Reads `GET /api/instance/public` through the auth client, loaded on first use. */
async function readServerPublicInstance(): Promise<PublicInstance> {
  const [{ AuthClient }, { messages }] = await Promise.all([
    import("#lib/server-api/auth-client.ts"),
    import("#lib/i18n/en.ts"),
  ]);
  return new AuthClient(messages.accountPages).publicInstance();
}

/** The page's one source link; the root layout asks the server for it in server mode. */
export const sourceLink = new SourceLink(
  sourceCodeUrl,
  isServerMode ? readServerPublicInstance : null,
);
