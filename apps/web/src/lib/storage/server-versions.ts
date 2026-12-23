// ServerVersions (VH-01.3, VH-02.2, VH-02.3, VH-03.3): server mode keeps tagged versions on the
// server, through `/api/diagrams/{diagram_id}/versions`. The server copies its own stored document,
// so tagging sends the revision this tab last loaded or saved, which ServerStorage remembers.
import { documentBytes } from "./diagram-document.ts";
import { diagramPath, ServerRequests, type ServerRequestOptions } from "./server-request.ts";
import type { ServerStorage } from "./server-storage.ts";
import { StorageError } from "./storage-adapter.ts";
import type {
  LoadedVersion,
  VersionInput,
  VersionStorage,
  VersionSummary,
} from "./version-storage.ts";

/** A version on the wire (`VersionBody` in the server's versions `dto.rs`). */
type VersionAnswer = {
  version_id: string;
  name: string;
  note: string;
  revision: number;
  created_at: string;
  author: string | null;
};

type ServerVersionsOptions = ServerRequestOptions & {
  /** The app's ServerStorage, which knows the revision of each diagram this tab holds. */
  diagrams: Pick<ServerStorage, "revisionOf">;
};

export class ServerVersions implements VersionStorage {
  readonly #diagrams: Pick<ServerStorage, "revisionOf">;
  readonly #requests: ServerRequests;

  constructor(options: ServerVersionsOptions) {
    this.#diagrams = options.diagrams;
    this.#requests = new ServerRequests(options);
  }

  async tag(diagramId: string, version: VersionInput): Promise<VersionSummary> {
    const revision = this.#diagrams.revisionOf(diagramId);
    if (revision === null) {
      throw new StorageError("not_found", `This tab has not saved the diagram ${diagramId}.`);
    }
    const text = JSON.stringify({ name: version.name, note: version.note, revision });
    const body = new TextEncoder().encode(text).buffer as ArrayBuffer;
    const answer = await this.#requests.send<unknown>("POST", versionsPath(diagramId), body);
    return this.#summaryOf(answer);
  }

  async list(diagramId: string): Promise<VersionSummary[]> {
    const answers = await this.#requests.send<unknown>("GET", versionsPath(diagramId));
    if (!Array.isArray(answers)) {
      throw this.#requests.unexpectedAnswer();
    }
    // The server lists the newest first (VH-02.2).
    return answers.map((answer) => this.#summaryOf(answer));
  }

  async load(diagramId: string, versionId: string): Promise<LoadedVersion> {
    const answer = await this.#requests.send<unknown>("GET", versionPath(diagramId, versionId));
    const summary = this.#summaryOf(answer);
    const { document } = answer as { document?: unknown };
    if (document === undefined) {
      throw this.#requests.unexpectedAnswer();
    }
    return { summary, bytes: documentBytes(document) };
  }

  async remove(diagramId: string, versionId: string): Promise<void> {
    await this.#requests.send<unknown>("DELETE", versionPath(diagramId, versionId));
  }

  #summaryOf(answer: unknown): VersionSummary {
    if (!isVersionAnswer(answer)) {
      throw this.#requests.unexpectedAnswer();
    }
    return {
      id: answer.version_id,
      name: answer.name,
      note: answer.note,
      taggedAt: answer.created_at,
      revision: answer.revision,
      author: answer.author,
    };
  }
}

function versionsPath(diagramId: string): string {
  return `${diagramPath(diagramId)}/versions`;
}

function versionPath(diagramId: string, versionId: string): string {
  return `${versionsPath(diagramId)}/${encodeURIComponent(versionId)}`;
}

function isVersionAnswer(answer: unknown): answer is VersionAnswer {
  if (typeof answer !== "object" || answer === null) {
    return false;
  }
  const { version_id, name, note, revision, created_at, author } = answer as Record<
    keyof VersionAnswer,
    unknown
  >;
  return (
    typeof version_id === "string" &&
    typeof name === "string" &&
    typeof note === "string" &&
    typeof revision === "number" &&
    typeof created_at === "string" &&
    (typeof author === "string" || author === null)
  );
}
