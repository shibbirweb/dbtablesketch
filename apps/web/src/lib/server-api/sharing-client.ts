// A shared diagram as anyone with its link reads it (SH-01.2, SH-03.6), and whether the visitor
// owns it (SH-01.6), and its versions (VH-06.1), on a `fetch` that tests can replace.
import { nextTask } from "#lib/state/next-task.ts";
import { documentBytes } from "#lib/storage/diagram-document.ts";
import type { LoadedVersion, VersionSummary } from "#lib/storage/version-storage.ts";

import { cutDocumentOut } from "./document-in-answer.ts";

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

/** A shared version on the wire (`SharedVersionListItemBody` in the server's sharing `dto.rs`). */
type SharedVersionAnswer = { version_id: string; name: string; created_at: string };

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
  readSharedDiagram(shareId: string, entityTag: string | null): Promise<SharedDiagramAnswer> {
    return this.#readDiagram(sharedPath(shareId), entityTag);
  }

  /**
   * The same for a diagram of the visitor's own, public or private, for its docs (DC-01.4). One that
   * is not there, or somebody else's, is `not_shared` too: the server does not say which.
   */
  readOwnDiagram(diagramId: string, entityTag: string | null): Promise<SharedDiagramAnswer> {
    return this.#readDiagram(ownPath(diagramId), entityTag);
  }

  async #readDiagram(path: string, entityTag: string | null): Promise<SharedDiagramAnswer> {
    const { response, bytes: answerBytes } = await this.#readBytes(path, entityTag);
    if (response.status === 304) {
      return { kind: "unchanged" };
    }
    const cutDocument = response.ok ? cutDocumentOut(answerBytes) : null;
    if (cutDocument !== null) {
      return { kind: "diagram", entityTag: response.headers.get("ETag"), ...cutDocument };
    }
    const body = parseJson(new TextDecoder().decode(answerBytes));
    if (isNotFound(response, body)) {
      return { kind: "not_shared" };
    }
    const { document } = (body ?? {}) as { document?: unknown };
    const diagramId = (document as { id?: unknown } | null | undefined)?.id;
    if (!response.ok || typeof diagramId !== "string") {
      throw new Error(this.#messages.unexpectedAnswer);
    }
    // Reading the answer and writing its document are a task each: a page may be open (DC-01.4).
    await nextTask();
    return {
      kind: "diagram",
      entityTag: response.headers.get("ETag"),
      diagramId,
      bytes: documentBytes(document),
    };
  }

  /** The diagram's versions, newest first, or null when it is not shared (VH-06.1). */
  async listVersions(shareId: string): Promise<VersionSummary[] | null> {
    const { response, body } = await this.#read(versionsPath(shareId));
    if (isNotFound(response, body)) {
      return null;
    }
    if (!response.ok || !Array.isArray(body) || !body.every(isSharedVersion)) {
      throw new Error(this.#messages.unexpectedAnswer);
    }
    return body.map(summaryOf);
  }

  /** A version with its document, or null when it is not there or the diagram is not shared. */
  async readVersion(shareId: string, versionId: string): Promise<LoadedVersion | null> {
    const path = `${versionsPath(shareId)}/${encodeURIComponent(versionId)}`;
    const { response, body } = await this.#read(path);
    if (isNotFound(response, body)) {
      return null;
    }
    const { document } = (body ?? {}) as { document?: unknown };
    if (!response.ok || !isSharedVersion(body) || document === undefined) {
      throw new Error(this.#messages.unexpectedAnswer);
    }
    return { summary: summaryOf(body), bytes: documentBytes(document) };
  }

  async #read(path: string): Promise<{ response: Response; body: unknown }> {
    const { response, bytes } = await this.#readBytes(path);
    return { response, body: parseJson(new TextDecoder().decode(bytes)) };
  }

  /** Asks once; throws when no answer came. */
  async #readBytes(
    path: string,
    entityTag: string | null = null,
  ): Promise<{ response: Response; bytes: ArrayBuffer }> {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (entityTag !== null) {
      headers["If-None-Match"] = entityTag;
    }
    try {
      const response = await this.#fetchFunction(path, {
        credentials: "same-origin",
        headers,
        signal: AbortSignal.timeout(answerWaitMilliseconds),
      });
      return { response, bytes: await response.arrayBuffer() };
    } catch (error) {
      throw new Error(this.#messages.unreachable, { cause: error });
    }
  }

  /**
   * Whether the visitor may open the diagram in the editor, which only its owner may (SH-01.4).
   * `HEAD`, since the document is already here. No answer is a no.
   */
  async isOwnDiagram(diagramId: string): Promise<boolean> {
    try {
      const response = await this.#fetchFunction(ownPath(diagramId), {
        method: "HEAD",
        credentials: "same-origin",
      });
      return response.ok;
    } catch {
      return false;
    }
  }
}

function ownPath(diagramId: string): string {
  return `/api/diagrams/${encodeURIComponent(diagramId)}`;
}

function sharedPath(shareId: string): string {
  return `/api/shared/${encodeURIComponent(shareId)}`;
}

function versionsPath(shareId: string): string {
  return `${sharedPath(shareId)}/versions`;
}

/** The server's own 404; a proxy's page says nothing about the diagram. */
function isNotFound(response: Response, body: unknown): boolean {
  const { error } = (body ?? {}) as { error?: { code?: unknown } | null };
  return response.status === 404 && error?.code === "not_found";
}

function isSharedVersion(answer: unknown): answer is SharedVersionAnswer {
  const { version_id, name, created_at } = (answer ?? {}) as Record<string, unknown>;
  return (
    typeof version_id === "string" && typeof name === "string" && typeof created_at === "string"
  );
}

/** Its note, author and revision are the owner's, and the server never sends them (VH-06.2). */
function summaryOf(answer: SharedVersionAnswer): VersionSummary {
  return {
    id: answer.version_id,
    name: answer.name,
    note: "",
    taggedAt: answer.created_at,
    revision: null,
    author: null,
  };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}
