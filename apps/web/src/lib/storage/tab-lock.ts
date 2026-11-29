// One editing tab per diagram (PG-08.6; 11-ui-architecture.md, Saving and recovery). The tab
// that opens a diagram first holds a Web Lock named after the diagram id; a second tab finds the
// lock taken and opens the diagram read-only. "Edit here" steals the lock, and a message on a
// BroadcastChannel tells the first tab, which turns read-only. Where the browser has no Web
// Locks, every tab edits (as before this feature).

/** The parts of the browser this needs, so tests can bring their own. */
export type TabLockBrowser = {
  locks: LockManager | undefined;
  createChannel: (channelName: string) => BroadcastChannel | undefined;
};

type TabLockMessage = { kind: "taken-over"; diagramId: string };

export function browserTabLockSupport(): TabLockBrowser {
  return {
    locks: globalThis.navigator?.locks,
    createChannel: (channelName) =>
      typeof BroadcastChannel === "function" ? new BroadcastChannel(channelName) : undefined,
  };
}

export const tabLockChannelName = "dbtablesketch-tab-locks";

export function tabLockName(diagramId: string): string {
  return `dbtablesketch-diagram-${diagramId}`;
}

function isTakeOverMessage(data: unknown, diagramId: string): data is TabLockMessage {
  return (
    data !== null &&
    typeof data === "object" &&
    (data as TabLockMessage).kind === "taken-over" &&
    (data as TabLockMessage).diagramId === diagramId
  );
}

export class TabLock {
  readonly #diagramId: string;
  readonly #browser: TabLockBrowser;
  readonly #onChange: (isEditingHere: boolean) => void;
  #channel: BroadcastChannel | undefined;
  #releaseLock: (() => void) | null = null;
  #isClosed = false;

  /** `onChange` hears whether this tab may edit, each time that changes after `start`. */
  constructor(
    diagramId: string,
    onChange: (isEditingHere: boolean) => void,
    browser: TabLockBrowser = browserTabLockSupport(),
  ) {
    this.#diagramId = diagramId;
    this.#onChange = onChange;
    this.#browser = browser;
  }

  /** Takes the lock when no other tab holds it. Resolves with whether this tab may edit. */
  async start(): Promise<boolean> {
    this.#channel = this.#browser.createChannel(tabLockChannelName);
    this.#channel?.addEventListener("message", (event: MessageEvent<unknown>) => {
      if (isTakeOverMessage(event.data, this.#diagramId)) {
        this.#lose();
      }
    });
    if (!this.#browser.locks) {
      return true;
    }
    return this.#hold({ ifAvailable: true });
  }

  /** "Edit here": takes the lock from the tab that holds it, which then turns read-only. */
  async takeOver(): Promise<boolean> {
    if (!this.#browser.locks) {
      return true;
    }
    const isHeld = await this.#hold({ steal: true });
    this.#channel?.postMessage({ kind: "taken-over", diagramId: this.#diagramId });
    return isHeld;
  }

  /** Lets go of the lock and stops listening, for example when the editor closes. */
  close(): void {
    this.#isClosed = true;
    this.#releaseLock?.();
    this.#releaseLock = null;
    this.#channel?.close();
  }

  #hold(options: LockOptions): Promise<boolean> {
    const locks = this.#browser.locks!;
    return new Promise((resolveHeld) => {
      locks
        .request(tabLockName(this.#diagramId), options, (lock) => {
          if (!lock || this.#isClosed) {
            resolveHeld(false);
            return undefined;
          }
          resolveHeld(true);
          // The lock is held until this promise settles: on close, or never while editing.
          return new Promise<void>((release) => {
            this.#releaseLock = release;
          });
        })
        .catch(() => {
          // Another tab stole the lock with "Edit here".
          this.#lose();
        });
    });
  }

  #lose(): void {
    if (this.#isClosed) {
      return;
    }
    this.#releaseLock = null;
    this.#onChange(false);
  }
}
