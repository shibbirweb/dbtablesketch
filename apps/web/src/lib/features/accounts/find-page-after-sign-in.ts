// The page /login and /sign-up open once the visitor is signed in (SV-04.1, PG-03.1): the one `next`
// names, or the start page. A page of the playground opens only while that is open, as the server
// leads a signed-in visitor to the start page otherwise (PG-01.5); the app's own router would not.
import { messages } from "#lib/i18n/en.ts";
import { isPlaygroundPage, pageAfterSignIn } from "#lib/server-api/page-after-sign-in.ts";
import { PlaygroundClient } from "#lib/server-api/playground-client.ts";

/** `address` is the sign-in or sign-up page's own, with its `next` and its hash. */
export async function findPageAfterSignIn(
  address: URL,
  playgroundClient = new PlaygroundClient(messages.accountPages),
): Promise<string> {
  const { origin, hash, searchParams } = address;
  const nextPage = pageAfterSignIn(searchParams.get("next"), origin, hash);
  if (!isPlaygroundPage(nextPage)) {
    return nextPage;
  }
  // Without an answer it counts as closed.
  const isPlaygroundOpen = await playgroundClient.readStatus().then(
    (status) => status.isOpen,
    () => false,
  );
  return isPlaygroundOpen ? nextPage : pageAfterSignIn(null, origin, hash);
}
