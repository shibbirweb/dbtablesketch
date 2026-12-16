// The signed-in user of the settings pages (/settings/...), read once by the settings layout and
// provided to its pages through Svelte context: the layout shows Instance in the navigation only
// to the admin, and /settings/instance sends anyone else to /settings/account (SV-05.1).
import { getContext, setContext } from "svelte";

import type { AuthClient, AuthUser } from "#lib/server-api/auth-client.ts";

/** Whether the user is known yet, the visitor is signed out, or the server could not say. */
export type SettingsSessionStatus = "loading" | "ready" | "signed-out" | "failed";

/** The role the server gives the instance admin (SV-03.2). */
export const adminRole = "admin";

export class SettingsSession {
  status = $state<SettingsSessionStatus>("loading");
  /** The signed-in user once `status` is `ready`. */
  user = $state<AuthUser | null>(null);
  readonly isAdmin = $derived(this.user?.role === adminRole);

  readonly #authClient: AuthClient;

  constructor(authClient: AuthClient) {
    this.#authClient = authClient;
  }

  /** Asks the server who is signed in (`GET /api/auth/session`). */
  async load(): Promise<void> {
    this.status = "loading";
    try {
      this.user = await this.#authClient.currentUser();
      this.status = this.user === null ? "signed-out" : "ready";
    } catch {
      this.user = null;
      this.status = "failed";
    }
  }
}

const contextKey = Symbol("settings-session");

export function provideSettingsSession(authClient: AuthClient): SettingsSession {
  return setContext(contextKey, new SettingsSession(authClient));
}

export function useSettingsSession(): SettingsSession {
  return getContext<SettingsSession>(contextKey);
}
