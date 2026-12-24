// The two sides compare mode shows (VH-08.2). Another pair is read, compared and opened before it
// takes the place of the one shown, so until then, and when it fails, the old one stays. Only the
// newest choice counts: an answer for an earlier one is dropped.
import type { CoreSession } from "#lib/state/core-session.svelte.ts";

import { compareSides, type Comparison } from "./compare-marks.ts";
import { sideKey, type CompareSide, type CompareSides } from "./compare-side.ts";

export type ShownPair = { sides: CompareSides; comparison: Comparison };

type ComparedPairOptions = {
  /** Compare mode's own core session. */
  session: Pick<CoreSession, "diff" | "open">;
  /** Resolves once the session's core has started. */
  started: Promise<unknown>;
  /** The side's file, or in words why it cannot be read. */
  readSide: (side: CompareSide) => Promise<ArrayBuffer | string>;
  /** Just before another pair is shown. */
  onNewPair: () => void;
  /** Why a choice was taken back; the first pair's reason is `problem`. */
  onRefused: (reason: string) => void;
};

export class ComparedPair {
  /** What the selectors show, which may still be on its way. */
  chosen: CompareSides = $state.raw({ base: { kind: "current" }, other: { kind: "current" } });
  shown = $state.raw<ShownPair | null>(null);
  isComparing = $state(false);
  /** Why there is nothing to show. */
  problem = $state<string | null>(null);

  readonly #options: ComparedPairOptions;
  #lastRequest = 0;
  #isClosed = false;

  constructor(options: ComparedPairOptions) {
    this.#options = options;
  }

  async choose(sides: CompareSides): Promise<void> {
    this.#lastRequest += 1;
    const request = this.#lastRequest;
    const isDropped = () => this.#isClosed || request !== this.#lastRequest;
    this.chosen = sides;
    this.isComparing = true;
    this.problem = null;
    try {
      const [base, other] = await this.#readSides(sides);
      if (isDropped()) {
        return;
      }
      await this.#options.started;
      const { session } = this.#options;
      const difference = await session.diff(base, other);
      if (isDropped()) {
        return;
      }
      const comparison = compareSides(base, other, difference);
      await session.open(
        new TextEncoder().encode(JSON.stringify(comparison.document)).buffer as ArrayBuffer,
      );
      // Shown even when another choice was made meanwhile: it is what the session has open now.
      if (!this.#isClosed) {
        this.#options.onNewPair();
        this.shown = { sides, comparison };
      }
    } catch (error) {
      if (!isDropped()) {
        this.#refuse(error instanceof Error ? error.message : String(error));
      }
    } finally {
      if (!isDropped()) {
        this.isComparing = false;
      }
    }
  }

  /** Answers still on their way are dropped. */
  close(): void {
    this.#isClosed = true;
  }

  async #readSides({ base, other }: CompareSides): Promise<[ArrayBuffer, ArrayBuffer]> {
    const baseReading = this.#readSide(base);
    // The same side twice is read once, so it cannot differ from itself.
    const otherReading = sideKey(base) === sideKey(other) ? baseReading : this.#readSide(other);
    return Promise.all([baseReading, otherReading]);
  }

  async #readSide(side: CompareSide): Promise<ArrayBuffer> {
    const file = await this.#options.readSide(side);
    if (typeof file === "string") {
      throw new Error(file);
    }
    return file;
  }

  #refuse(reason: string): void {
    if (this.shown === null) {
      this.problem = reason;
      return;
    }
    this.chosen = this.shown.sides;
    this.#options.onRefused(reason);
  }
}
