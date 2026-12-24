// The core session a shared diagram is drawn in, for the shared view and the embed: the document is
// opened in it when it is read and at every save after that (SH-03.6). The page's component is
// shared-diagram-page.svelte.
import { appVersion } from "#lib/app-info.ts";
import { CoreRequestError, startCoreWorker } from "#lib/core";
import { sharingMessages } from "#lib/i18n/sharing-messages.ts";
import type { SharedDiagramAnswer } from "#lib/server-api/sharing-client.ts";
import { CoreSession } from "#lib/state/core-session.svelte.ts";

import { SharedDiagram } from "./shared-diagram.svelte.ts";

/** Reads the diagram from the server, or the design preview's sample. */
export type ReadSharedDiagram = (entityTag: string | null) => Promise<SharedDiagramAnswer>;

/** The read-only canvas, once it is on the page. */
type DrawnCanvas = { showReopenedDocument: () => Promise<void> };

export class SharedDiagramSession {
  readonly session = new CoreSession(startCoreWorker());
  readonly diagram: SharedDiagram;
  canvas = $state.raw<DrawnCanvas | null>(null);

  readonly #started: Promise<unknown>;

  constructor(readDiagram: ReadSharedDiagram) {
    this.#started = this.session.start(appVersion);
    // Told by the first document that waits for it.
    this.#started.catch(() => undefined);
    this.diagram = new SharedDiagram({
      read: readDiagram,
      draw: (bytes) => this.#drawDocument(bytes),
    });
  }

  open(): void {
    this.diagram.open();
  }

  close(): void {
    this.diagram.close();
    this.session.close();
  }

  /** Opened anew rather than changed, so a page left open keeps no undo steps of every save. */
  async #drawDocument(bytes: ArrayBuffer): Promise<void> {
    await this.#started;
    try {
      await this.session.open(bytes);
    } catch (error) {
      if (error instanceof CoreRequestError && error.code === "unsupported") {
        throw new Error(sharingMessages.tooNewToOpen, { cause: error });
      }
      throw error;
    }
    await this.canvas?.showReopenedDocument();
  }
}
