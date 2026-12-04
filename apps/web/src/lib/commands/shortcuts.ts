// Key matching for registry shortcuts (11-ui-architecture.md, Commands, menus and shortcuts).
// Shortcuts are written `Mod+Shift+Alt+key`, where Mod is Cmd on macOS and Ctrl elsewhere.
// - With Alt, the key matches on `event.code`, because Option changes the typed character on
//   macOS (Option+M types "µ")
// - Otherwise the key matches on `event.key`, so it follows the character printed on the user's
//   key, with `event.code` as the fallback when a modifier changes the character (Shift+1 types
//   "!", Shift+\ types "|")
// - A punctuation key without an explicit Shift ignores Shift, since some layouts need Shift to
//   type it (`+`, `=`)

const codesByKey: Record<string, string> = {
  "\\": "Backslash",
  "=": "Equal",
  "-": "Minus",
  "/": "Slash",
  "'": "Quote",
  ";": "Semicolon",
  ",": "Comma",
  ".": "Period",
};

type ParsedShortcut = {
  key: string;
  hasMod: boolean;
  hasShift: boolean;
  hasAlt: boolean;
};

function parseShortcut(shortcut: string): ParsedShortcut {
  // The last part is the key, which may itself be "+" (`+`, `Mod++`).
  const parts =
    shortcut === "+"
      ? ["+"]
      : shortcut.endsWith("++")
        ? [...shortcut.slice(0, -2).split("+"), "+"]
        : shortcut.split("+");
  const key = parts.at(-1) ?? "";
  const modifiers = new Set(parts.slice(0, -1));
  return {
    key,
    hasMod: modifiers.has("Mod"),
    hasShift: modifiers.has("Shift"),
    hasAlt: modifiers.has("Alt"),
  };
}

/** The `event.code` of a key on a US layout: `KeyT`, `Digit1`, `Backslash`, `Enter`. */
function codeForKey(key: string): string {
  if (/^[a-z]$/i.test(key)) {
    return `Key${key.toUpperCase()}`;
  }
  if (/^[0-9]$/.test(key)) {
    return `Digit${key}`;
  }
  return codesByKey[key] ?? key;
}

export function matchesShortcut(event: KeyboardEvent, shortcut: string): boolean {
  const { key, hasMod, hasShift, hasAlt } = parseShortcut(shortcut);
  const isModPressed = event.metaKey || event.ctrlKey;
  if (isModPressed !== hasMod || event.altKey !== hasAlt) {
    return false;
  }
  const isCharacter = key.length === 1;
  const isLetterOrDigit = /^[a-z0-9]$/i.test(key);
  const ignoresShift = isCharacter && !isLetterOrDigit && !hasShift;
  if (!ignoresShift && event.shiftKey !== hasShift) {
    return false;
  }
  if (hasAlt) {
    return event.code === codeForKey(key);
  }
  const keyMatches = isCharacter
    ? event.key.toLowerCase() === key.toLowerCase()
    : event.key === key;
  if (keyMatches) {
    return true;
  }
  return (hasShift || hasMod) && event.code === codeForKey(key);
}

/** Input types that take typed text; buttons, checkboxes and radios do not. */
const textInputTypes = new Set([
  "text",
  "search",
  "email",
  "password",
  "url",
  "tel",
  "number",
  "date",
  "datetime-local",
  "month",
  "time",
  "week",
]);

/** Whether the key press happens while typing in a text field or editable text. */
export function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  if (target.isContentEditable || target.tagName === "TEXTAREA" || target.tagName === "SELECT") {
    return true;
  }
  return target instanceof HTMLInputElement && textInputTypes.has(target.type);
}

/**
 * Whether a key press belongs to a menu or dialog: it happens inside one, or a menu is open but
 * has not taken the focus yet (a right-click menu takes it a frame after it opens), so Escape
 * then only closes the menu and keeps the selection (SE-05.3).
 */
export function isInMenuOrDialog(target: EventTarget | null): boolean {
  if (target instanceof HTMLElement && target.closest("[role=menu], [role=dialog]") !== null) {
    return true;
  }
  return isMenuOpen();
}

/** Whether a menu is open on the page, focused or not. */
function isMenuOpen(): boolean {
  return (
    typeof document !== "undefined" &&
    document.querySelector("[role=menu][data-state=open]") !== null
  );
}
