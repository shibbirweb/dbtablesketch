// A shared diagram kept up to date (SH-03.6, SH-03.7), for the shared view and the embed: read when
// the page opens, asked again every 30 seconds while the page is visible and at once when it is
// shown again, never while it is hidden. A failed request changes nothing that is on the page and
// is tried at the next turn. Once the diagram is not shared the page says so for good: its share id
// never opens anything again (SH-01.3).
import type { SharedDiagramAnswer } from "#lib/server-api/sharing-client.ts";

export const checkEveryMilliseconds = 30_000;

export type SharedDiagramState =
  | { kind: "opening" }
  | { kind: "shown"; diagramId: string }
  | { kind: "not_shared" }
  /** It could not be read or drawn yet; the next turn tries again. */
  | { kind: "not_opened"; reason: string };

/** The page's visibility, `document` but for tests. */
export type PageVisibility = Pick<
  Document,
  "visibilityState" | "addEventListener" | "removeEventListener"
>;

type SharedDiagramOptions = {
  /** Reads the diagram, or whether it changed since `entityTag`. */
  read: (entityTag: string | null) => Promise<SharedDiagramAnswer>;
  /** Puts the document on the page, in place of the one shown; rejects when it cannot be drawn. */
  draw: (bytes: ArrayBuffer) => Promise<void>;
  visibility?: PageVisibility;
};

export class SharedDiagram {
  state = $state.raw<SharedDiagramState>({ kind: "opening" });

  readonly #read: SharedDiagramOptions["read"];
  readonly #draw: SharedDiagramOptions["draw"];
  readonly #visibility: PageVisibility;
  /** The revision on the page. */
  #entityTag: string | null = null;
  #nextCheck: ReturnType<typeof setTimeout> | undefined;
  #isChecking = false;
  /** The page was shown again while an older check was still waiting for its answer. */
  #isCheckWanted = false;
  #isClosed = false;

  constructor({ read, draw, visibility = document }: SharedDiagramOptions) {
    this.#read = read;
    this.#draw = draw;
    this.#visibility = visibility;
  }

  /** Reads the diagram, also in a tab opened in the background, and starts checking for saves. */
  open(): void {
    this.#visibility.addEventListener("visibilitychange", this.#followVisibility);
    void this.#check();
  }

  close(): void {
    this.#isClosed = true;
    clearTimeout(this.#nextCheck);
    this.#visibility.removeEventListener("visibilitychange", this.#followVisibility);
  }

  readonly #followVisibility = (): void => {
    clearTimeout(this.#nextCheck);
    if (this.#visibility.visibilityState === "visible") {
      void this.#check();
    }
  };

  async #check(): Promise<void> {
    if (this.#isChecking) {
      this.#isCheckWanted = true;
      return;
    }
    this.#isChecking = true;
    this.#isCheckWanted = false;
    try {
      const answer = await this.#read(this.#entityTag);
      if (!this.#isClosed) {
        await this.#take(answer);
      }
    } catch (error) {
      if (this.state.kind !== "shown") {
        this.state = { kind: "not_opened", reason: (error as Error).message };
      }
    }
    this.#isChecking = false;
    this.#planNextCheck();
  }

  async #take(answer: SharedDiagramAnswer): Promise<void> {
    if (answer.kind === "not_shared") {
      this.state = { kind: "not_shared" };
      this.close();
    } else if (answer.kind === "diagram") {
      await this.#draw(answer.bytes);
      this.#entityTag = answer.entityTag;
      this.state = { kind: "shown", diagramId: answer.diagramId };
    }
  }

  #planNextCheck(): void {
    if (this.#isClosed || this.#visibility.visibilityState !== "visible") {
      return;
    }
    if (this.#isCheckWanted) {
      void this.#check();
      return;
    }
    clearTimeout(this.#nextCheck);
    this.#nextCheck = setTimeout(() => void this.#check(), checkEveryMilliseconds);
  }
}
