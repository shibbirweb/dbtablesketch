// Where /login goes after a sign-in (SV-04.1): the page `next` names only when it is a path on
// this server, else the start page. The server writes `next` (decision D15 of the server-accounts
// plan), but anyone can send a link with their own, so it is never trusted as an address.

/** The start page, where sign-in goes when `next` is missing or not a path on this server. */
export const startPagePath = "/";

/** The playground's list (PG-01), which the server closes with its setting. */
export const playgroundPagePath = "/draw";

/**
 * The path, query and hash to open after signing in on a page at `origin`. `next` counts only
 * when it starts with exactly one `/` (not `//` or `/\`, which browsers read as another host) and
 * still names `origin` once parsed, so `https://example.com`, `//example.com` and paths a browser
 * would rewrite into another host all open the start page. `hash` is the sign-in page's own: the
 * browser keeps it over the server's redirect, which never sees it, so a link that holds a schema
 * (PG-04) still has it here and opens after signing in.
 */
export function pageAfterSignIn(next: string | null, origin: string, hash = ""): string {
  if (next === null || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return `${startPagePath}${hash}`;
  }
  let address: URL;
  try {
    address = new URL(next, origin);
  } catch {
    return `${startPagePath}${hash}`;
  }
  if (address.origin !== new URL(origin).origin) {
    return `${startPagePath}${hash}`;
  }
  return `${address.pathname}${address.search}${address.hash || hash}`;
}

/**
 * Where a link that holds a schema opens for a signed-out visitor while the playground is open
 * (PG-04.4): the playground's list, with the query and the hash of the start page they opened. Null
 * when they came without a link or from another page, which needs signing in.
 */
export function playgroundPageForLink(
  next: string | null,
  origin: string,
  hash: string,
): string | null {
  const linkAddress = new URL(pageAfterSignIn(next, origin, hash), origin);
  if (linkAddress.pathname !== startPagePath || linkAddress.hash === "") {
    return null;
  }
  return `${playgroundPagePath}${linkAddress.search}${linkAddress.hash}`;
}

/** Whether the path is the playground's list or a page below it. */
export function isPlaygroundPage(path: string): boolean {
  return /^\/draw(?:[/?#]|$)/.test(path);
}
