// Key matching for registry shortcuts (11-ui-architecture.md, Commands, menus and shortcuts,
// Keyboard). Shortcuts are written `Mod+Shift+Alt+key`, where Mod is Cmd on macOS and Ctrl
// elsewhere. Every shortcut works on any keyboard layout (NV-09.2):
// - A key matches on `event.key`, so it follows the character printed on the user's key
//   (German Ctrl+Z is the key printed Z, wherever it sits)
// - `event.code` (the key's US position) is the fallback only when the layout cannot type the
//   key: a letter or digit shortcut when the layout types a non-Latin character there (French
//   `à` on the 0 key, Russian letters), or a Shift shortcut for a digit or punctuation key when
//   Shift turns it into another character that is not a letter (US Shift+1 types "!", Shift+\
//   types "|"). A Latin letter or punctuation the layout typed is never a fallback, so German
//   Ctrl+Y is redo, not undo, and German Ctrl+- does not open the shortcuts sheet
// - Alt shortcuts match on the letter (Alt does not change it on Windows and Linux) or on
//   `event.code` (Option changes it on macOS: Option+M types "µ")
// - A punctuation key without an explicit Shift ignores Shift, since some layouts need Shift to
//   type it (`+`, `=`, German `/`)
// - A match on the key wins over a match on the code across all commands (`shortcutMatch`), so
//   German Ctrl+Shift+# (which types ') adds an index, and the left panel toggles there with
//   Ctrl+Shift+< (the `IntlBackslash` key, which prints |)

/** The US positions of a punctuation key; `\` also sits left of Z on ISO keyboards. */
const codesByKey: Record<string, string[]> = {
  "\\": ["Backslash", "IntlBackslash"],
  "=": ["Equal"],
  "-": ["Minus"],
  "/": ["Slash"],
  "'": ["Quote"],
  ";": ["Semicolon"],
  ",": ["Comma"],
  ".": ["Period"],
};

/** How a key press matches a shortcut: by the typed character, by the key's position, or not. */
export type ShortcutMatch = "key" | "code" | "none";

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

/** The `event.code` values of a key on a US layout: `KeyT`, `Digit1`, `Backslash`, `Enter`. */
function codesForKey(key: string): string[] {
  if (isLetter(key)) {
    return [`Key${key.toUpperCase()}`];
  }
  if (/^[0-9]$/.test(key)) {
    return [`Digit${key}`];
  }
  return codesByKey[key] ?? [key];
}

function isLetter(key: string): boolean {
  return /^[a-z]$/i.test(key);
}

/** A character a US keyboard types: space to `~`. */
function isAsciiCharacter(key: string): boolean {
  return key.length === 1 && key >= " " && key <= "~";
}

/** Whether the key press reaches a shortcut by its position, since the layout cannot type it. */
function isCodeFallback(event: KeyboardEvent, parsed: ParsedShortcut): boolean {
  const isLetterOrDigit = /^[a-z0-9]$/i.test(parsed.key);
  if (isLetterOrDigit && !isAsciiCharacter(event.key)) {
    return true;
  }
  return parsed.hasShift && !isLetter(parsed.key) && !isLetter(event.key);
}

export function shortcutMatch(event: KeyboardEvent, shortcut: string): ShortcutMatch {
  const parsed = parseShortcut(shortcut);
  const { key, hasMod, hasShift, hasAlt } = parsed;
  const isModPressed = event.metaKey || event.ctrlKey;
  if (isModPressed !== hasMod || event.altKey !== hasAlt) {
    return "none";
  }
  const isCharacter = key.length === 1;
  const isLetterOrDigit = /^[a-z0-9]$/i.test(key);
  const ignoresShift = isCharacter && !isLetterOrDigit && !hasShift;
  if (!ignoresShift && event.shiftKey !== hasShift) {
    return "none";
  }
  const keyMatches = isCharacter
    ? event.key.toLowerCase() === key.toLowerCase()
    : event.key === key;
  if (keyMatches && (!hasAlt || isLetter(key))) {
    return "key";
  }
  if (!codesForKey(key).includes(event.code)) {
    return "none";
  }
  if (hasAlt || isCodeFallback(event, parsed)) {
    return "code";
  }
  return "none";
}

export function matchesShortcut(event: KeyboardEvent, shortcut: string): boolean {
  return shortcutMatch(event, shortcut) !== "none";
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

/** Marks the code editor, whose keys are its own while it has the focus (CM-06.4). */
export const codeEditorAttribute = "data-code-editor";

/** Formats the code (CM-08.2), in the editor and beside it. */
export const formatCodeShortcut = "Shift+Alt+F";

/** Whether the code editor has used this key press already, so no shortcut runs on it. */
export function isUsedByCodeEditor(event: KeyboardEvent): boolean {
  return (
    event.defaultPrevented &&
    event.target instanceof HTMLElement &&
    event.target.closest(`[${codeEditorAttribute}]`) !== null
  );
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
