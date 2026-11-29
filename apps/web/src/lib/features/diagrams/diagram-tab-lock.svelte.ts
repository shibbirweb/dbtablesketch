// The editor's view of the tab lock (PG-08.6): whether this tab may edit the diagram, and
// "Edit here" to take editing over from another tab.
import { TabLock, type TabLockBrowser } from "#lib/storage/tab-lock.ts";

export class DiagramTabLock {
  readonly #lock: TabLock;
  /** False while another tab edits this diagram; this tab is read-only then. */
  isEditingHere = $state(true);

  constructor(diagramId: string, browser?: TabLockBrowser) {
    this.#lock = new TabLock(
      diagramId,
      (isEditingHere) => {
        this.isEditingHere = isEditingHere;
      },
      browser,
    );
  }

  async start(): Promise<void> {
    this.isEditingHere = await this.#lock.start();
  }

  async takeOver(): Promise<void> {
    this.isEditingHere = await this.#lock.takeOver();
  }

  close(): void {
    this.#lock.close();
  }
}
