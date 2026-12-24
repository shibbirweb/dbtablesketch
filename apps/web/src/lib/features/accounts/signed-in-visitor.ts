// A signed-in visitor to /login or /sign-up is sent to the start page (AC-01.4; decision D5 of
// the instance-settings-and-accounts plan: the start page stands in for the dashboard). The
// server serves both pages to anyone, so the page asks who is signed in.
import { goto } from "$app/navigation";
import { resolve } from "$app/paths";

import type { AuthClient } from "#lib/server-api/auth-client.ts";

/**
 * Opens the start page when the visitor is signed in and answers whether it did. A failed check
 * leaves the visitor on the page, signed out as far as it knows. `hash` goes along: it may be a
 * link that holds a schema (PG-04).
 */
export async function sendSignedInVisitorHome(authClient: AuthClient, hash = ""): Promise<boolean> {
  let isSignedIn: boolean;
  try {
    isSignedIn = (await authClient.currentUser()) !== null;
  } catch {
    return false;
  }
  if (!isSignedIn) {
    return false;
  }
  // eslint-disable-next-line svelte/no-navigation-without-resolve -- the resolved start page with a hash
  await goto(`${resolve("/")}${hash}`, { replaceState: true });
  return true;
}
