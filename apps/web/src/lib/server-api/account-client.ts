// The signed-in user's own account (AC-01.5 to AC-01.8) for the server build's /settings/account:
// `GET` and `PATCH /api/account`, `POST /api/account/password` and the two sign-outs (SV-04.9).
// A missing or wrong current password is 422 `wrong_password` with the error under
// `current_password` (decision D8 of the instance-settings-and-accounts plan); every failure is an
// `AuthRequestError` (server-api-request.ts).
import type { AuthUser } from "#lib/server-api/auth-client.ts";
import { ServerApiRequester, type AuthClientMessages } from "#lib/server-api/server-api-request.ts";

/** What the profile form changes; a field left out keeps its stored value. */
export type ProfileChanges = {
  name?: string;
  email?: string;
  /** Needed only for a new email. */
  currentPassword?: string;
};

/** The password form's values. */
export type PasswordChange = { currentPassword: string; newPassword: string };

/** The account endpoints, on a `fetch` that tests can replace. */
export class AccountClient {
  readonly #requester: ServerApiRequester;

  constructor(messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#requester = new ServerApiRequester(messages, fetchFunction);
  }

  /** `GET /api/account`: the signed-in user. */
  async readAccount(): Promise<AuthUser> {
    const answer = await this.#requester.send<{ user: AuthUser }>("GET", "/api/account");
    return answer.user;
  }

  /** `PATCH /api/account` with only the given fields; answers the user as stored now. */
  async updateProfile(changes: ProfileChanges): Promise<AuthUser> {
    const body: Record<string, string> = {};
    if (changes.name !== undefined) {
      body.name = changes.name;
    }
    if (changes.email !== undefined) {
      body.email = changes.email;
    }
    if (changes.currentPassword !== undefined) {
      body.current_password = changes.currentPassword;
    }
    const answer = await this.#requester.send<{ user: AuthUser }>("PATCH", "/api/account", body);
    return answer.user;
  }

  /** `POST /api/account/password`: 204; this session stays and every other one ends (AC-01.6). */
  async changePassword(change: PasswordChange): Promise<void> {
    await this.#requester.sendWithoutAnswer("POST", "/api/account/password", {
      current_password: change.currentPassword,
      new_password: change.newPassword,
    });
  }

  /** `POST /api/auth/sign-out`: ends this browser's session (SV-04.9). */
  async signOut(): Promise<void> {
    await this.#requester.sendWithoutAnswer("POST", "/api/auth/sign-out");
  }

  /** `POST /api/auth/sign-out-everywhere`: ends every session of the user (SV-04.9). */
  async signOutEverywhere(): Promise<void> {
    await this.#requester.sendWithoutAnswer("POST", "/api/auth/sign-out-everywhere");
  }
}
