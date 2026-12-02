// A yes or no per id with a signal of its own (PF-01.5): what is selected, or touched by the
// lasso. A component that reads one id's flag runs again only when that flag changes, so a
// change of thousands of ids wakes the components of the ids it changed, not every one.
import type { Id } from "@dbtablesketch/core-protocol";
import { createSubscriber } from "svelte/reactivity";

/**
 * One id's flag. Its signal comes from `createSubscriber`, so the component that reads a flag
 * first, and so makes it, is subscribed too: Svelte does not track a `$state` made inside the
 * reaction that reads it.
 */
class IdFlag {
  #isOn = false;
  #notify: (() => void) | undefined;
  #subscribe = createSubscriber((update) => {
    this.#notify = update;
    return () => {
      this.#notify = undefined;
    };
  });

  get isOn(): boolean {
    this.#subscribe();
    return this.#isOn;
  }

  set isOn(isOn: boolean) {
    if (isOn !== this.#isOn) {
      this.#isOn = isOn;
      this.#notify?.();
    }
  }
}

/**
 * A flag per id, made when it is first read and switched only for the ids that change, so the
 * work of a change follows the ids it changed, not every id read so far.
 */
export class IdFlags {
  // Not reactive itself: each flag is.
  #flagById = new Map<Id, IdFlag>();
  #onIds: ReadonlySet<Id> = new Set();

  /** Whether the id is on; in a reaction, it runs again only when this id's flag changes. */
  isOn(id: Id): boolean {
    let flag = this.#flagById.get(id);
    if (!flag) {
      flag = new IdFlag();
      flag.isOn = this.#onIds.has(id);
      this.#flagById.set(id, flag);
    }
    return flag.isOn;
  }

  /** Turns these ids on and every other off, switching only the ids that change. */
  replace(ids: Iterable<Id>): void {
    // A plain set, kept whole; the flags are the reactive part.
    const nextIds = new Set(ids);
    for (const id of this.#onIds) {
      if (!nextIds.has(id)) {
        this.#switch(id, false);
      }
    }
    for (const id of nextIds) {
      if (!this.#onIds.has(id)) {
        this.#switch(id, true);
      }
    }
    this.#onIds = nextIds;
  }

  #switch(id: Id, isOn: boolean): void {
    const flag = this.#flagById.get(id);
    if (flag) {
      flag.isOn = isOn;
    }
  }
}
