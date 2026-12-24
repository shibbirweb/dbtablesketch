// A document on the server that the docs opened on their own follow (DC-01.4, DC-06.1): read when the
// page opens and again at every save, by the rule of the shared view and the embed (SH-03.6).
import type { Diagram } from "@dbtablesketch/core-protocol";

import { startShortSession } from "#lib/features/diagrams/start-short-session.ts";
import { SharedDiagram, type PageVisibility } from "#lib/features/sharing/shared-diagram.svelte.ts";
import type { SharedDiagramAnswer } from "#lib/server-api/sharing-client.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";

import { readSavedDocument } from "./read-saved-document.ts";

/** Reads the diagram, or whether it changed since `entityTag`. */
export type ReadFollowedDiagram = (entityTag: string | null) => Promise<SharedDiagramAnswer>;

export class FollowedDocument {
  readonly diagram: SharedDiagram;
  /** The document as last read; there once the diagram is `shown`. */
  document = $state.raw<Diagram | null>(null);
  /** Another number for every document read. */
  documentVersion = $state(0);

  readonly #startSession: () => Promise<CoreSession>;
  /** Started with the page, so the core loads while the document does. */
  #firstSession: Promise<CoreSession> | null = null;

  constructor(
    read: ReadFollowedDiagram,
    {
      startSession = startShortSession,
      visibility,
    }: { startSession?: () => Promise<CoreSession>; visibility?: PageVisibility } = {},
  ) {
    this.#startSession = startSession;
    this.diagram = new SharedDiagram({ read, draw: (bytes) => this.#take(bytes), visibility });
  }

  open(): void {
    this.#firstSession = this.#startSession();
    // Told by the first document that waits for it.
    this.#firstSession.catch(() => undefined);
    this.diagram.open();
  }

  close(): void {
    this.diagram.close();
    this.#firstSession?.then((session) => session.close()).catch(() => undefined);
    this.#firstSession = null;
  }

  async #take(bytes: ArrayBuffer): Promise<void> {
    const starting = this.#firstSession ?? this.#startSession();
    this.#firstSession = null;
    this.document = await readSavedDocument(
      async () => bytes,
      () => starting,
    );
    this.documentVersion += 1;
  }
}
