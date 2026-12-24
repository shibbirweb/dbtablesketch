// What the server says of its playground (PG-01.5): `GET /api/playground`, which needs no session.
import { ServerApiRequester, type AuthClientMessages } from "#lib/server-api/server-api-request.ts";

export type PlaygroundStatus = {
  /** Whether `/draw` is open. */
  isOpen: boolean;
  /** The most tables a playground diagram may have (PG-02.1); null is no cap. */
  tableCap: number | null;
};

/** How long a page waits for the cap: without an answer nothing is capped. */
const tableCapWaitMilliseconds = 3000;

/** The playground's endpoint, on a `fetch` that tests can replace. */
export class PlaygroundClient {
  readonly #requester: ServerApiRequester;

  constructor(messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#requester = new ServerApiRequester(messages, fetchFunction);
  }

  /** `GET /api/playground`; anything but `true` reads as closed, and but a number as no cap. */
  async readStatus(): Promise<PlaygroundStatus> {
    const answer = await this.#requester.send<{ open?: unknown; table_cap?: unknown }>(
      "GET",
      "/api/playground",
    );
    return {
      isOpen: answer.open === true,
      tableCap: typeof answer.table_cap === "number" ? answer.table_cap : null,
    };
  }

  /**
   * The table cap alone; null too when the server does not answer in time, since the cap protects
   * nothing on it and drawing goes on without it.
   */
  readTableCap(): Promise<number | null> {
    return new Promise((resolveCap) => {
      const waitTimer = setTimeout(() => resolveCap(null), tableCapWaitMilliseconds);
      this.readStatus()
        .then(
          ({ tableCap }) => resolveCap(tableCap),
          () => resolveCap(null),
        )
        .finally(() => clearTimeout(waitTimer));
    });
  }
}
