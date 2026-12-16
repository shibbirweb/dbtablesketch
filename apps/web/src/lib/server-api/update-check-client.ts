// The update check (SV-08) for the server build's /settings/instance: `GET` (the last result,
// never a request to GitHub) and `POST /api/instance/update-check` (Check for updates). The wire
// format is the server's (`UpdateCheckBody`, decision D8 of the update-check plan); the page works
// with the camel case names below. A member gets 403 `forbidden` (SV-08.8) as `AuthRequestError`.
import {
  updateCheckModes,
  type UpdateCheckMode,
} from "#lib/server-api/instance-settings-client.ts";
import { ServerApiRequester, type AuthClientMessages } from "#lib/server-api/server-api-request.ts";

/** The release line the running server was built for; `dev` never asks GitHub (SV-08.5). */
export const updateCheckChannels = ["stable", "beta", "dev"] as const;

export type UpdateCheckChannel = (typeof updateCheckChannels)[number];

/** How the server was installed, which picks the upgrade command (SV-08.6). */
export const updateInstallMethods = ["docker", "binary"] as const;

export type UpdateInstallMethod = (typeof updateInstallMethods)[number];

/** The last check's result; times are RFC 3339 as the server sent them. */
export type UpdateCheckResult =
  | { kind: "developmentBuild" }
  | { kind: "latest"; checkedAt: string }
  | {
      kind: "newerRelease";
      checkedAt: string;
      version: string;
      publishedAt: string;
      /** Markdown, which the page shows as text, never as HTML (SV-08.6). */
      notes: string;
      /** The release page; empty when the answer's was not an `https:` URL. */
      url: string;
    }
  | { kind: "failed"; checkedAt: string };

/** What the Updates section shows. */
export type UpdateCheckStatus = {
  mode: UpdateCheckMode;
  runningVersion: string;
  channel: UpdateCheckChannel;
  installMethod: UpdateInstallMethod;
  /** Null in `off` mode and before the first check. */
  result: UpdateCheckResult | null;
};

const updateCheckPath = "/api/instance/update-check";

/** The update check endpoints, on a `fetch` that tests can replace. */
export class UpdateCheckClient {
  readonly #requester: ServerApiRequester;

  constructor(messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#requester = new ServerApiRequester(messages, fetchFunction);
  }

  /** `GET /api/instance/update-check`: the last result (the admin only). */
  async readStatus(): Promise<UpdateCheckStatus> {
    const answer = await this.#requester.send<Record<string, unknown>>("GET", updateCheckPath);
    return updateCheckStatusOf(answer);
  }

  /** `POST /api/instance/update-check`: checks now, or answers the cached result. */
  async checkNow(): Promise<UpdateCheckStatus> {
    const answer = await this.#requester.send<Record<string, unknown>>("POST", updateCheckPath);
    return updateCheckStatusOf(answer);
  }
}

function textOf(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** The address when it is an `https:` URL, else empty: the page links to it. */
function httpsUrlOf(value: unknown): string {
  const text = textOf(value);
  return URL.canParse(text) && new URL(text).protocol === "https:" ? text : "";
}

/** The status from the server's answer; a missing or unknown value reads safely. */
export function updateCheckStatusOf(answer: Record<string, unknown>): UpdateCheckStatus {
  return {
    mode: updateCheckModes.find((mode) => mode === answer.mode) ?? "off",
    runningVersion: textOf(answer.running_version),
    channel: updateCheckChannels.find((channel) => channel === answer.channel) ?? "dev",
    installMethod:
      updateInstallMethods.find((installMethod) => installMethod === answer.install_method) ??
      "binary",
    result: updateCheckResultOf(answer.result),
  };
}

/** The result by its `kind`; an unknown kind or a missing value reads as no result. */
function updateCheckResultOf(wireResult: unknown): UpdateCheckResult | null {
  if (typeof wireResult !== "object" || wireResult === null) {
    return null;
  }
  const result = wireResult as Record<string, unknown>;
  switch (result.kind) {
    case "development_build":
      return { kind: "developmentBuild" };
    case "latest":
      return { kind: "latest", checkedAt: textOf(result.checked_at) };
    case "newer_release":
      return {
        kind: "newerRelease",
        checkedAt: textOf(result.checked_at),
        version: textOf(result.version),
        publishedAt: textOf(result.published_at),
        notes: textOf(result.notes),
        url: httpsUrlOf(result.url),
      };
    case "failed":
      return { kind: "failed", checkedAt: textOf(result.checked_at) };
    default:
      return null;
  }
}
