// ServerStorage (SV-06.9): server mode keeps saved diagrams on the server, through
// `/api/diagrams` (decision D7 of the server-storage plan). Every diagram on the server has a
// revision; a save sends the revision this tab last opened or saved (`base_revision`), so a save
// over someone else's newer one answers 409 `revision_conflict` instead of replacing it. The
// storage port has no revision, so this adapter remembers the revision of each diagram it loaded
// or saved (decision D13); a diagram it never loaded or saved is created with `POST`.
import { messages } from "#lib/i18n/en.ts";

import { describeDiagramFile } from "./diagram-summary.ts";
import { renameDiagramDocument } from "./diagram-document.ts";
import { StorageError, type DiagramSummary, type StorageAdapter } from "./storage-adapter.ts";

/** One item of `GET /api/diagrams` (`DiagramListItemBody` in the server's `dto.rs`). */
type DiagramListItem = {
  id: string;
  name: string;
  dialect: DiagramSummary["dialect"];
  table_count: number;
  updated_at: string;
};

/** `GET /api/diagrams/{id}`: the document as JSON inside the envelope (D9). */
type DiagramAnswer = { revision: number; updated_at: string; document: unknown };

/** `POST` (201) and `PUT` (200): the diagram's new revision. */
type SavedAnswer = { revision: number; updated_at: string };

/** The messages this adapter writes itself, for failures without an API answer. */
export type ServerStorageMessages = {
  unreachable: string;
  unexpectedAnswer: string;
};

type ServerStorageOptions = {
  /** Replaced in tests; the browser's `fetch` otherwise. */
  fetchFunction?: typeof fetch;
  messages?: ServerStorageMessages;
};

const diagramsPath = "/api/diagrams";

export class ServerStorage implements StorageAdapter {
  readonly #fetchFunction: typeof fetch;
  readonly #messages: ServerStorageMessages;
  /** The revision of each diagram this tab last loaded or saved, sent as `base_revision`. */
  readonly #revisions = new Map<string, number>();

  constructor(options: ServerStorageOptions = {}) {
    // Called through a function, since `fetch` taken off `globalThis` throws "Illegal invocation".
    this.#fetchFunction = options.fetchFunction ?? ((input, init) => globalThis.fetch(input, init));
    this.#messages = options.messages ?? messages.serverStorage;
  }

  /** The revision this tab holds for the diagram, or null when it never loaded or saved it. */
  revisionOf(diagramId: string): number | null {
    return this.#revisions.get(diagramId) ?? null;
  }

  async list(): Promise<DiagramSummary[]> {
    const items = await this.#request<unknown>("GET", diagramsPath);
    if (!Array.isArray(items)) {
      throw this.#unexpectedAnswer();
    }
    // The server lists the newest first (decision D6).
    return items.map((item) => summaryOf(item as DiagramListItem));
  }

  async load(diagramId: string): Promise<ArrayBuffer> {
    const answer = await this.#request<DiagramAnswer>("GET", diagramPath(diagramId));
    if (!isSavedAnswer(answer) || answer.document === undefined) {
      throw this.#unexpectedAnswer();
    }
    this.#revisions.set(diagramId, answer.revision);
    // The file format's own layout (diagram-document.ts): 2-space indentation, a final newline.
    const text = `${JSON.stringify(answer.document, null, 2)}\n`;
    return new TextEncoder().encode(text).buffer as ArrayBuffer;
  }

  /** The server reads the list fields from the document itself (D4), so the summary is not sent. */
  async save(diagramId: string, bytes: ArrayBuffer): Promise<void> {
    await this.#saveDocument(diagramId, bytes);
  }

  /**
   * Creates the diagram with `POST` even when this tab already holds its id (DM-07.4: a file
   * opened from the launchpad never replaces a diagram on the server); an id the server holds
   * answers the `exists` problem.
   */
  async create(diagramId: string, bytes: ArrayBuffer): Promise<void> {
    const answer = await this.#request<SavedAnswer>("POST", diagramsPath, bytes);
    if (!isSavedAnswer(answer)) {
      throw this.#unexpectedAnswer();
    }
    this.#revisions.set(diagramId, answer.revision);
  }

  /**
   * Loads the document, changes its name and saves it with the revision it loaded (decision D15).
   * Only the static diagram list renames through the port; the server's list comes with DM-01.
   */
  async rename(diagramId: string, diagramName: string): Promise<DiagramSummary> {
    const bytes = renameDiagramDocument(await this.load(diagramId), diagramName);
    const saved = await this.#saveDocument(diagramId, bytes);
    const { id, name, dialect, tableCount } = describeDiagramFile(bytes);
    return { id, name, dialect, tableCount, savedAt: saved.updated_at };
  }

  async remove(diagramId: string): Promise<void> {
    await this.#request<unknown>("DELETE", diagramPath(diagramId));
    this.#revisions.delete(diagramId);
  }

  /** `PUT` with the remembered revision, or `POST` for a diagram this tab never loaded or saved. */
  async #saveDocument(diagramId: string, bytes: ArrayBuffer): Promise<SavedAnswer> {
    const baseRevision = this.#revisions.get(diagramId);
    const answer =
      baseRevision === undefined
        ? await this.#request<SavedAnswer>("POST", diagramsPath, bytes)
        : await this.#request<SavedAnswer>(
            "PUT",
            `${diagramPath(diagramId)}?base_revision=${baseRevision}`,
            bytes,
          );
    if (!isSavedAnswer(answer)) {
      throw this.#unexpectedAnswer();
    }
    this.#revisions.set(diagramId, answer.revision);
    return answer;
  }

  /**
   * Sends one same-origin request and returns its JSON body (undefined for 204). No answer is the
   * `offline` problem; 404 `not_found`; 409 `revision_conflict` is `conflict` with the server's
   * revision; 409 `diagram_exists` is `exists` (DM-07.4); any other failure is `failed` with the
   * server's message.
   */
  async #request<Answer>(
    method: "GET" | "POST" | "PUT" | "DELETE",
    path: string,
    documentBytes?: ArrayBuffer,
  ): Promise<Answer> {
    let response: Response;
    try {
      response = await this.#fetchFunction(path, {
        method,
        credentials: "same-origin",
        headers:
          documentBytes === undefined
            ? { Accept: "application/json" }
            : { Accept: "application/json", "Content-Type": "application/json" },
        body: documentBytes,
      });
    } catch (error) {
      throw new StorageError("offline", this.#messages.unreachable, { cause: error });
    }
    if (response.status === 204) {
      return undefined as Answer;
    }
    const answerBody = await readJson(response);
    if (response.ok) {
      if (answerBody === undefined) {
        throw this.#unexpectedAnswer();
      }
      return answerBody as Answer;
    }
    throw this.#errorOf(response, answerBody);
  }

  #errorOf(response: Response, answerBody: unknown): StorageError {
    const error = (answerBody as { error?: unknown } | undefined)?.error;
    if (typeof error !== "object" || error === null) {
      return this.#unexpectedAnswer();
    }
    const { code, message, revision } = error as {
      code?: unknown;
      message?: unknown;
      revision?: unknown;
    };
    if (typeof code !== "string" || typeof message !== "string") {
      return this.#unexpectedAnswer();
    }
    if (response.status === 404) {
      return new StorageError("not_found", message);
    }
    if (code === "revision_conflict") {
      const storedRevision = typeof revision === "number" ? revision : null;
      return new StorageError("conflict", message, { storedRevision });
    }
    if (code === "diagram_exists") {
      return new StorageError("exists", message);
    }
    return new StorageError("failed", message);
  }

  #unexpectedAnswer(): StorageError {
    return new StorageError("failed", this.#messages.unexpectedAnswer);
  }
}

function diagramPath(diagramId: string): string {
  return `${diagramsPath}/${encodeURIComponent(diagramId)}`;
}

function summaryOf(item: DiagramListItem): DiagramSummary {
  return {
    id: item.id,
    name: item.name,
    dialect: item.dialect,
    tableCount: item.table_count,
    savedAt: item.updated_at,
  };
}

function isSavedAnswer(answer: unknown): answer is SavedAnswer {
  if (typeof answer !== "object" || answer === null) {
    return false;
  }
  const { revision, updated_at } = answer as { revision?: unknown; updated_at?: unknown };
  return typeof revision === "number" && typeof updated_at === "string";
}

/** The answer's JSON body, or undefined when it has none or it is not JSON. */
async function readJson(response: Response): Promise<unknown> {
  try {
    return (await response.json()) as unknown;
  } catch {
    return undefined;
  }
}
