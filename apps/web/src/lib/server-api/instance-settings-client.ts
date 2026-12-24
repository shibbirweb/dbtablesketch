// The admin's instance settings (SV-05.1 to SV-05.5) for the server build's /settings/instance:
// `GET` and `PUT /api/instance/settings`. The wire keys are the server's (`sign_up_open`,
// `playground_open`, `playground_table_cap`, `snapshot_expiry`, `update_check`; decision D2 of the
// instance-settings-and-accounts plan); the page works with the names below. A member gets 403
// `forbidden` and a refused value 422 `invalid_fields` with the error under the setting's wire key
// (decision D6), both as `AuthRequestError`.
import { ServerApiRequester, type AuthClientMessages } from "#lib/server-api/server-api-request.ts";

/** How the server looks for new releases (SV-08.1); `off` on a new instance. */
export const updateCheckModes = ["off", "manual", "daily"] as const;

export type UpdateCheckMode = (typeof updateCheckModes)[number];

/** The instance settings the page shows and saves. */
export type InstanceSettings = {
  /** Whether anyone may create an account at /sign-up (SV-05.5, SV-05.6). */
  isSignUpOpen: boolean;
  /** Whether anyone may draw at /draw without an account (PG-01.5); on on a new instance. */
  isPlaygroundOpen: boolean;
  /** The most tables a playground diagram may have (PG-02.1); null is no cap. */
  playgroundTableCap: number | null;
  /** Whether snapshot links expire (PG-05.1); off on a new instance. */
  isSnapshotExpiryOn: boolean;
  updateCheck: UpdateCheckMode;
};

/** Each setting's key in the API, which is also the key of its field error (decision D6). */
export const instanceSettingWireKeys = {
  isSignUpOpen: "sign_up_open",
  isPlaygroundOpen: "playground_open",
  playgroundTableCap: "playground_table_cap",
  isSnapshotExpiryOn: "snapshot_expiry",
  updateCheck: "update_check",
} as const satisfies Record<keyof InstanceSettings, string>;

/** The instance settings endpoints, on a `fetch` that tests can replace. */
export class InstanceSettingsClient {
  readonly #requester: ServerApiRequester;

  constructor(messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#requester = new ServerApiRequester(messages, fetchFunction);
  }

  /** `GET /api/instance/settings`: every setting with its value (the admin only). */
  async readSettings(): Promise<InstanceSettings> {
    const answer = await this.#requester.send<Record<string, unknown>>(
      "GET",
      "/api/instance/settings",
    );
    return instanceSettingsOf(answer);
  }

  /**
   * `PUT /api/instance/settings` with only the changed settings; answers every setting as the
   * server saved it.
   */
  async saveSettings(changes: Partial<InstanceSettings>): Promise<InstanceSettings> {
    const body: Record<string, unknown> = {};
    for (const [settingName, wireKey] of Object.entries(instanceSettingWireKeys)) {
      const value = changes[settingName as keyof InstanceSettings];
      if (value !== undefined) {
        body[wireKey] = value;
      }
    }
    const answer = await this.#requester.send<Record<string, unknown>>(
      "PUT",
      "/api/instance/settings",
      body,
    );
    return instanceSettingsOf(answer);
  }
}

/** The settings from the server's answer; a missing or unknown value reads as its default. */
function instanceSettingsOf(answer: Record<string, unknown>): InstanceSettings {
  const updateCheck = answer[instanceSettingWireKeys.updateCheck];
  const playgroundTableCap = answer[instanceSettingWireKeys.playgroundTableCap];
  return {
    isSignUpOpen: answer[instanceSettingWireKeys.isSignUpOpen] === true,
    isPlaygroundOpen: answer[instanceSettingWireKeys.isPlaygroundOpen] !== false,
    playgroundTableCap: typeof playgroundTableCap === "number" ? playgroundTableCap : null,
    isSnapshotExpiryOn: answer[instanceSettingWireKeys.isSnapshotExpiryOn] === true,
    updateCheck: updateCheckModes.find((mode) => mode === updateCheck) ?? "off",
  };
}
