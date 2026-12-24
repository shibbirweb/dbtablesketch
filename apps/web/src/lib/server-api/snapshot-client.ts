// Snapshots of a server's playground (PG-07.3, PG-07.5): `POST /api/snapshots` and
// `GET /api/snapshots/{snapshot_id}`, neither of which needs a session.
import { documentBytes } from "#lib/storage/diagram-document.ts";

import {
  AuthRequestError,
  ServerApiRequester,
  unexpectedAnswerCode,
  type AuthClientMessages,
} from "./server-api-request.ts";

/** What `GET /api/snapshots/{snapshot_id}` says. */
export type SnapshotAnswer =
  | {
      kind: "snapshot";
      /** When it was taken, as RFC 3339 text. */
      createdAt: string;
      /** The document's own id. */
      diagramId: string;
      bytes: ArrayBuffer;
    }
  /** It was there and is past its date (PG-05.3). */
  | { kind: "expired" }
  /** No snapshot has the id. */
  | { kind: "not_found" };

/** The snapshot endpoints, on a `fetch` that tests can replace. */
export class SnapshotClient {
  readonly #requester: ServerApiRequester;
  readonly #messages: AuthClientMessages;

  constructor(messages: AuthClientMessages, fetchFunction?: typeof fetch) {
    this.#messages = messages;
    this.#requester = new ServerApiRequester(messages, fetchFunction);
  }

  /** Stores the document as it is and answers the snapshot's id; throws `AuthRequestError`. */
  async createSnapshot(document: ArrayBuffer): Promise<string> {
    const answer = await this.#requester.send<{ snapshot_id?: unknown } | null>(
      "POST",
      "/api/snapshots",
      document,
    );
    if (typeof answer?.snapshot_id !== "string") {
      throw this.#unexpectedAnswer();
    }
    return answer.snapshot_id;
  }

  /** Opens a snapshot, which the server counts as an opening (PG-05.2). Throws without an answer. */
  async readSnapshot(snapshotId: string): Promise<SnapshotAnswer> {
    let answer: { created_at?: unknown; document?: { id?: unknown } | null } | null;
    try {
      answer = await this.#requester.send(
        "GET",
        `/api/snapshots/${encodeURIComponent(snapshotId)}`,
      );
    } catch (error) {
      if (error instanceof AuthRequestError && error.code === "snapshot_expired") {
        return { kind: "expired" };
      }
      if (error instanceof AuthRequestError && error.code === "not_found") {
        return { kind: "not_found" };
      }
      throw error;
    }
    const { created_at: createdAt, document } = answer ?? {};
    if (typeof createdAt !== "string" || typeof document?.id !== "string") {
      throw this.#unexpectedAnswer();
    }
    return { kind: "snapshot", createdAt, diagramId: document.id, bytes: documentBytes(document) };
  }

  #unexpectedAnswer(): AuthRequestError {
    return new AuthRequestError({
      code: unexpectedAnswerCode,
      message: this.#messages.unexpectedAnswer,
      status: 200,
    });
  }
}
