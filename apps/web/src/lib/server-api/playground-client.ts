// What the server says of its playground (PG-01.5): `GET /api/playground`, which needs no session.
import { ServerApiRequester, type AuthClientMessages } from "#lib/server-api/server-api-request.ts";

/** Whether `/draw` is open. */
export type PlaygroundStatus = { isOpen: boolean };

/** The playground's endpoint, on a `fetch` that tests can replace. */
export class PlaygroundClient {
  readonly #requester: ServerApiRequester;

  constructor(messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#requester = new ServerApiRequester(messages, fetchFunction);
  }

  /** `GET /api/playground`; anything but `true` reads as closed. */
  async readStatus(): Promise<PlaygroundStatus> {
    const answer = await this.#requester.send<{ open?: unknown }>("GET", "/api/playground");
    return { isOpen: answer.open === true };
  }
}
