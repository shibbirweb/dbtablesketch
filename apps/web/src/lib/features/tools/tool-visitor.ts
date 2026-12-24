// Who is on a tools page of a server (IM-12.3, PG-06.2), which decides where Create diagram puts the
// diagram and where the way back to the diagrams leads.
import type { AuthClient } from "#lib/server-api/auth-client.ts";
import type { PlaygroundClient } from "#lib/server-api/playground-client.ts";

/**
 * `signed_in` draws on the server; signed out, `playground` draws in this browser while the
 * playground is open, and `needs_sign_in` signs in first while it is closed.
 */
export type ToolVisitor = "signed_in" | "playground" | "needs_sign_in";

/**
 * Asks the server. Without an answer about the session the visitor counts as signed in, and Save
 * says the rest; without one about the playground, it counts as closed.
 */
export async function readToolVisitor(
  authClient: Pick<AuthClient, "currentUser">,
  playgroundClient: Pick<PlaygroundClient, "readStatus">,
): Promise<ToolVisitor> {
  try {
    if ((await authClient.currentUser()) !== null) {
      return "signed_in";
    }
  } catch {
    return "signed_in";
  }
  try {
    return (await playgroundClient.readStatus()).isOpen ? "playground" : "needs_sign_in";
  } catch {
    return "needs_sign_in";
  }
}
