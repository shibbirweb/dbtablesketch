// Runs once before SvelteKit's router starts.
import { hashSafeToDecode } from "#lib/features/diagram-links/hash-safe-to-decode.ts";

/**
 * The router decodes the hash when it enters a page and stops on a badly encoded one, so such a
 * link would leave a page that does not work: its hash is replaced first (PG-04.5).
 */
export function init(): void {
  const { hash } = window.location;
  const safeHash = hashSafeToDecode(hash);
  if (safeHash !== hash) {
    history.replaceState(history.state, "", safeHash);
  }
}
