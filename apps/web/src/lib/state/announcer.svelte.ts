// Announcer (TH-04.3): what the editor says to screen readers after an action, read by one
// `sr-only` `aria-live="polite"` paragraph, as the design preview's one live region. A message
// is cleared first and set on the next turn, so the same message twice in a row is read again,
// and several messages in one turn (the undo label, then the action's richer wording) leave only
// the last one.
import { getContext, setContext } from "svelte";

const contextKey = Symbol("announcer");

export class Announcer {
  /** The message the live region holds now. */
  message = $state("");
  #pendingTimer: ReturnType<typeof setTimeout> | null = null;

  /** Says a message to screen readers, again when it is the same as the last one. */
  say(message: string): void {
    if (this.#pendingTimer !== null) {
      clearTimeout(this.#pendingTimer);
    }
    this.message = "";
    this.#pendingTimer = setTimeout(() => {
      this.#pendingTimer = null;
      this.message = message;
    }, 0);
  }
}

export function setAnnouncerContext(announcer: Announcer): Announcer {
  return setContext(contextKey, announcer);
}

export function useAnnouncer(): Announcer {
  return getContext<Announcer>(contextKey);
}
