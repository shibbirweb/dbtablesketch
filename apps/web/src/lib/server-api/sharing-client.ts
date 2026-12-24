// A shared diagram as anyone with its link reads it (SH-01.2, SH-03.6), and whether the visitor
// owns it (SH-01.6), on a `fetch` that tests can replace.
import { documentBytes } from "#lib/storage/diagram-document.ts";

/** What `GET /api/shared/{share_id}` says. */
export type SharedDiagramAnswer =
  | {
      kind: "diagram";
      /** Names this revision; sent back to ask whether there is a newer one. */
      entityTag: string | null;
      /** The document's own id, for asking whether the visitor owns it. */
      diagramId: string;
      bytes: ArrayBuffer;
    }
  /** The revision asked with is still the newest. */
  | { kind: "unchanged" }
  /** Private, deleted, or never a share id: the server does not say which (SH-01.3). */
  | { kind: "not_shared" };

export type SharingClientMessages = { unreachable: string; unexpectedAnswer: string };

/** A request without an answer for this long has failed, so the next check is not held up. */
const answerWaitMilliseconds = 30_000;

export class SharingClient {
  readonly #messages: SharingClientMessages;
  readonly #fetchFunction: typeof fetch;

  constructor(messages: SharingClientMessages, fetchFunction?: typeof fetch) {
    this.#messages = messages;
    // Called through a function, since `fetch` taken off `globalThis` throws "Illegal invocation".
    this.#fetchFunction = fetchFunction ?? ((input, init) => globalThis.fetch(input, init));
  }

  /** Reads the diagram, or only whether it changed since `entityTag`. Throws when neither came. */
  async readSharedDiagram(shareId: string, entityTag: string | null): Promise<SharedDiagramAnswer> {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (entityTag !== null) {
      headers["If-None-Match"] = entityTag;
    }
    let response: Response;
    let body: unknown;
    try {
      response = await this.#fetchFunction(`/api/shared/${encodeURIComponent(shareId)}`, {
        credentials: "same-origin",
        headers,
        signal: AbortSignal.timeout(answerWaitMilliseconds),
      });
      if (response.status === 304) {
        return { kind: "unchanged" };
      }
      const text = await response.text();
      body = parseJson(text);
    } catch (error) {
      throw new Error(this.#messages.unreachable, { cause: error });
    }
    const { document, error } = (body ?? {}) as { document?: unknown; error?: unknown };
    // A proxy's own 404 page says nothing about the diagram.
    if (response.status === 404 && (error as { code?: unknown } | null)?.code === "not_found") {
      return { kind: "not_shared" };
    }
    const diagramId = (document as { id?: unknown } | null | undefined)?.id;
    if (!response.ok || typeof diagramId !== "string") {
      throw new Error(this.#messages.unexpectedAnswer);
    }
    return {
      kind: "diagram",
      entityTag: response.headers.get("ETag"),
      diagramId,
      bytes: documentBytes(document),
    };
  }

  /**
   * Whether the visitor may open the diagram in the editor, which only its owner may (SH-01.4).
   * `HEAD`, since the document is already here. No answer is a no.
   */
  async isOwnDiagram(diagramId: string): Promise<boolean> {
    try {
      const response = await this.#fetchFunction(`/api/diagrams/${encodeURIComponent(diagramId)}`, {
        method: "HEAD",
        credentials: "same-origin",
      });
      return response.ok;
    } catch {
      return false;
    }
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}
