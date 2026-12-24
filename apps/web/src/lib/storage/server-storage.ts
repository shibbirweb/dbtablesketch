// ServerStorage (SV-06.9): server mode keeps saved diagrams on the server, through
// `/api/diagrams` (decision D7 of the server-storage plan). Every diagram on the server has a
// revision; a save sends the revision this tab last opened or saved (`base_revision`), so a save
// over someone else's newer one answers 409 `revision_conflict` instead of replacing it. The
// storage port has no revision, so this adapter remembers the revision of each diagram it loaded
// or saved (decision D13); a diagram it never loaded or saved is created with `POST`.
import { documentBytes, renameDiagramDocument } from "./diagram-document.ts";
import {
  diagramPath,
  diagramsPath,
  ServerRequests,
  type ServerRequestOptions,
} from "./server-request.ts";
import type { DiagramSummary, StorageAdapter } from "./storage-adapter.ts";

/** One item of `GET /api/diagrams` (`DiagramListItemBody` in the server's `dto.rs`). */
type DiagramListItem = {
  id: string;
  name: string;
  dialect: DiagramSummary["dialect"];
  table_count: number;
  updated_at: string;
  revision?: unknown;
  description?: unknown;
  created_at?: unknown;
  thumbnail_revision?: unknown;
  is_favorite?: unknown;
  visibility?: unknown;
};

/** Who can open a diagram besides its owner (SH-01.1): nobody, or anyone with its link. */
export type DiagramVisibility = "private" | "public";

/** A diagram's visibility as the server holds it, with the id in its link while it is public. */
export type StoredAccess = { visibility: DiagramVisibility; shareId: string | null };

/** One diagram on the server dashboard (DM-01.1, DM-11.1): the list's fields for its card. */
export type DashboardDiagram = {
  id: string;
  name: string;
  description: string;
  dialect: DiagramSummary["dialect"];
  tableCount: number;
  /** When the diagram was last saved, as an ISO 8601 date and time. */
  editedAt: string;
  /** When the diagram was first saved on the server, as an ISO 8601 date and time. */
  createdAt: string;
  /** The revision of its thumbnail (SV-06.13), or null when it has none. */
  thumbnailRevision: number | null;
  /** Whether the signed-in user starred it (DM-10.1). */
  isFavorite: boolean;
  /** Whether anyone with its link can look at it (DM-09.3). */
  visibility: DiagramVisibility;
  /**
   * The stored revision when the list was read; Edit refuses to save over a newer one (DM-08.2).
   * 0 when the server sent none, which no stored diagram has, so such a diagram is never edited.
   */
  revision: number;
};

/** `GET /api/diagrams/{id}`: the document as JSON inside the envelope (D9). */
type DiagramAnswer = {
  revision: number;
  updated_at: string;
  document: unknown;
  visibility?: unknown;
  share_id?: unknown;
};

/** The answer of the two sharing requests (SH-01.1, SH-02.4). */
type AccessAnswer = { visibility?: unknown; share_id?: unknown };

const privateAccess: StoredAccess = { visibility: "private", shareId: null };

/**
 * `POST` (201) and `PUT` (200): the diagram's new revision. `PUT` also says who can look at it, which
 * another tab may have changed (SH-04.2).
 */
type SavedAnswer = { revision: number; updated_at: string } & AccessAnswer;

export class ServerStorage implements StorageAdapter {
  readonly #requests: ServerRequests;
  /** The revision of each diagram this tab last loaded or saved, sent as `base_revision`. */
  readonly #revisions = new Map<string, number>();
  /** Who can look at each of those diagrams, as the server last said. */
  readonly #access = new Map<string, StoredAccess>();

  constructor(options: ServerRequestOptions = {}) {
    this.#requests = new ServerRequests(options);
  }

  /** The revision this tab holds for the diagram, or null when it never loaded or saved it. */
  revisionOf(diagramId: string): number | null {
    return this.#revisions.get(diagramId) ?? null;
  }

  /** Who can look at the diagram, or null when this tab never loaded or saved it. */
  accessOf(diagramId: string): StoredAccess | null {
    return this.#access.get(diagramId) ?? null;
  }

  /** Makes the diagram public or private (SH-01.1); its revision stays. */
  async setVisibility(diagramId: string, visibility: DiagramVisibility): Promise<StoredAccess> {
    const answer = await this.#requests.send<AccessAnswer>(
      "PUT",
      `${diagramPath(diagramId)}/visibility`,
      new Blob([JSON.stringify({ visibility })]),
    );
    return this.#rememberAccess(diagramId, answer);
  }

  /** Gives a public diagram a new link; the old one stops working (SH-02.4). */
  async makeNewLink(diagramId: string): Promise<StoredAccess> {
    const answer = await this.#requests.send<AccessAnswer>(
      "POST",
      `${diagramPath(diagramId)}/share-link`,
    );
    return this.#rememberAccess(diagramId, answer);
  }

  async list(): Promise<DiagramSummary[]> {
    const items = await this.#requests.send<unknown>("GET", diagramsPath);
    if (!Array.isArray(items)) {
      throw this.#requests.unexpectedAnswer();
    }
    // The server lists the newest first (decision D6).
    return items.map((item) => summaryOf(item as DiagramListItem));
  }

  /** The signed-in user's diagrams with every field the dashboard's cards show, in one request. */
  async listDashboard(): Promise<DashboardDiagram[]> {
    const items = await this.#requests.send<unknown>("GET", diagramsPath);
    if (!Array.isArray(items)) {
      throw this.#requests.unexpectedAnswer();
    }
    return items.map((item) => dashboardDiagramOf(item as DiagramListItem));
  }

  /** Stars or unstars a diagram for the signed-in user (DM-10.1); both are idempotent. */
  async setFavorite(diagramId: string, isFavorite: boolean): Promise<void> {
    await this.#requests.send<unknown>(isFavorite ? "PUT" : "DELETE", favoritePath(diagramId));
  }

  /**
   * Stores a WebP as the thumbnail of a saved revision (SV-06.13, DM-01.6). A newer thumbnail
   * already stored (409 `thumbnail_outdated`) is kept and resolves quietly; any other failure is a
   * `StorageError`.
   */
  async uploadThumbnail(diagramId: string, revision: number, image: Blob): Promise<void> {
    await this.#requests.send<unknown>("PUT", thumbnailAddress(diagramId, revision), image, {
      contentType: "image/webp",
      harmlessErrorCode: "thumbnail_outdated",
    });
  }

  /**
   * Stores a PNG as the image of a public diagram at a saved revision (SH-04.2). A newer image
   * already stored (409 `share_image_outdated`) is kept and resolves quietly; any other failure is
   * a `StorageError`.
   */
  async uploadShareImage(diagramId: string, revision: number, image: Blob): Promise<void> {
    await this.#requests.send<unknown>(
      "PUT",
      `${diagramPath(diagramId)}/share-image?revision=${revision}`,
      image,
      { contentType: "image/png", harmlessErrorCode: "share_image_outdated" },
    );
  }

  /**
   * The document as the server holds it now, with its revision, or null when the diagram is
   * private. Unlike `load` it changes nothing this tab knows, so its next save still finds a newer
   * revision of somebody else.
   */
  async readPublicDocument(
    diagramId: string,
  ): Promise<{ revision: number; bytes: ArrayBuffer } | null> {
    const answer = await this.#requests.send<DiagramAnswer>("GET", diagramPath(diagramId));
    if (!isSavedAnswer(answer) || answer.document === undefined) {
      throw this.#requests.unexpectedAnswer();
    }
    return storedAccessOf(answer)?.visibility === "public"
      ? { revision: answer.revision, bytes: documentBytes(answer.document) }
      : null;
  }

  async load(diagramId: string): Promise<ArrayBuffer> {
    const answer = await this.#requests.send<DiagramAnswer>("GET", diagramPath(diagramId));
    if (!isSavedAnswer(answer) || answer.document === undefined) {
      throw this.#requests.unexpectedAnswer();
    }
    this.#revisions.set(diagramId, answer.revision);
    this.#access.set(diagramId, storedAccessOf(answer) ?? privateAccess);
    return documentBytes(answer.document);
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
    const answer = await this.#requests.send<SavedAnswer>("POST", diagramsPath, bytes);
    if (!isSavedAnswer(answer)) {
      throw this.#requests.unexpectedAnswer();
    }
    this.#revisions.set(diagramId, answer.revision);
    this.#access.set(diagramId, privateAccess);
  }

  /**
   * Loads the document, changes its name and saves it with the revision it loaded (decision D15).
   * Only the static diagram list renames through the port; the server's list comes with DM-01.
   */
  async rename(diagramId: string, diagramName: string): Promise<DiagramSummary> {
    // Loaded here alone, so the start page does not load the file format's validator (PF-03.1).
    const { describeDiagramFile } = await import("./diagram-summary.ts");
    const bytes = renameDiagramDocument(await this.load(diagramId), diagramName);
    const saved = await this.#saveDocument(diagramId, bytes);
    const { id, name, dialect, tableCount } = describeDiagramFile(bytes);
    return { id, name, dialect, tableCount, savedAt: saved.updated_at };
  }

  async remove(diagramId: string): Promise<void> {
    await this.#requests.send<unknown>("DELETE", diagramPath(diagramId));
    this.#revisions.delete(diagramId);
    this.#access.delete(diagramId);
  }

  /** `PUT` with the remembered revision, or `POST` for a diagram this tab never loaded or saved. */
  async #saveDocument(diagramId: string, bytes: ArrayBuffer): Promise<SavedAnswer> {
    const baseRevision = this.#revisions.get(diagramId);
    const accessBefore = this.#access.get(diagramId);
    const answer =
      baseRevision === undefined
        ? await this.#requests.send<SavedAnswer>("POST", diagramsPath, bytes)
        : await this.#requests.send<SavedAnswer>(
            "PUT",
            `${diagramPath(diagramId)}?base_revision=${baseRevision}`,
            bytes,
          );
    if (!isSavedAnswer(answer)) {
      throw this.#requests.unexpectedAnswer();
    }
    this.#revisions.set(diagramId, answer.revision);
    if (baseRevision === undefined) {
      // A new diagram is private.
      this.#access.set(diagramId, privateAccess);
    } else if (this.#access.get(diagramId) === accessBefore) {
      // Not over the answer of a choice made in this tab while the save was on its way.
      this.#access.set(diagramId, storedAccessOf(answer) ?? accessBefore ?? privateAccess);
    }
    return answer;
  }

  #rememberAccess(diagramId: string, answer: AccessAnswer): StoredAccess {
    const access = storedAccessOf(answer);
    if (access === null) {
      throw this.#requests.unexpectedAnswer();
    }
    this.#access.set(diagramId, access);
    return access;
  }
}

/** The access in an answer, or null when it says none; a public diagram always has a share id. */
function storedAccessOf(answer: AccessAnswer): StoredAccess | null {
  if (answer.visibility === "public" && typeof answer.share_id === "string") {
    return { visibility: "public", shareId: answer.share_id };
  }
  return answer.visibility === "private" ? privateAccess : null;
}

function favoritePath(diagramId: string): string {
  return `${diagramPath(diagramId)}/favorite`;
}

/**
 * Where a dashboard card loads a diagram's thumbnail (SV-06.14), with its revision in the address,
 * so a newer thumbnail is a new address and the browser never shows an older one (DM-01.7).
 */
export function thumbnailAddress(diagramId: string, thumbnailRevision: number): string {
  return `${diagramPath(diagramId)}/thumbnail?revision=${thumbnailRevision}`;
}

/** The dashboard's fields; a field that is missing or of the wrong type reads as empty. */
function dashboardDiagramOf(item: DiagramListItem): DashboardDiagram {
  const { thumbnail_revision } = item;
  return {
    id: item.id,
    name: item.name,
    description: typeof item.description === "string" ? item.description : "",
    dialect: item.dialect,
    tableCount: item.table_count,
    editedAt: item.updated_at,
    createdAt: typeof item.created_at === "string" ? item.created_at : item.updated_at,
    thumbnailRevision:
      typeof thumbnail_revision === "number" && Number.isInteger(thumbnail_revision)
        ? thumbnail_revision
        : null,
    isFavorite: item.is_favorite === true,
    visibility: item.visibility === "public" ? "public" : "private",
    revision: typeof item.revision === "number" ? item.revision : 0,
  };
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
