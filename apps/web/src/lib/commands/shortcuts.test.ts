// Registry shortcuts match on every keyboard layout (11-ui-architecture.md, Commands, menus and
// shortcuts): Alt shortcuts on `event.code`, character keys on `event.key` with `event.code` as
// the fallback when a modifier changes the character, and only text fields count as typing.
import { describe, expect, test } from "vitest";

import { matchesShortcut, shortcutMatch } from "./shortcuts.ts";

type KeyPress = Partial<
  Pick<KeyboardEvent, "key" | "code" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey">
>;

function keyPress(press: KeyPress): KeyboardEvent {
  return {
    key: "",
    code: "",
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    ...press,
  } as KeyboardEvent;
}

describe("matchesShortcut", () => {
  test("a letter matches on its character, with or without Caps Lock, but not with Shift", () => {
    expect(matchesShortcut(keyPress({ key: "t", code: "KeyT" }), "T")).toBe(true);
    expect(matchesShortcut(keyPress({ key: "T", code: "KeyT" }), "T")).toBe(true);
    expect(matchesShortcut(keyPress({ key: "T", code: "KeyT", shiftKey: true }), "T")).toBe(false);
    // German QWERTZ swaps Y and Z: Ctrl+Z is the key printed Z, wherever it sits.
    expect(matchesShortcut(keyPress({ key: "z", code: "KeyY", ctrlKey: true }), "Mod+Z")).toBe(
      true,
    );
  });

  test("Mod is Ctrl or Cmd, and other modifiers must match exactly", () => {
    expect(matchesShortcut(keyPress({ key: "z", ctrlKey: true }), "Mod+Z")).toBe(true);
    expect(matchesShortcut(keyPress({ key: "z", metaKey: true }), "Mod+Z")).toBe(true);
    expect(matchesShortcut(keyPress({ key: "Z", metaKey: true, shiftKey: true }), "Mod+Z")).toBe(
      false,
    );
    expect(
      matchesShortcut(keyPress({ key: "Z", metaKey: true, shiftKey: true }), "Mod+Shift+Z"),
    ).toBe(true);
    expect(matchesShortcut(keyPress({ key: "z" }), "Mod+Z")).toBe(false);
  });

  test("Alt shortcuts match on the key's position, since Option changes the character", () => {
    expect(matchesShortcut(keyPress({ key: "µ", code: "KeyM", altKey: true }), "Alt+M")).toBe(true);
  });

  test("Shift+1 matches the ! a US layout types, and the 1 key on other layouts", () => {
    expect(matchesShortcut(keyPress({ key: "!", code: "Digit1", shiftKey: true }), "Shift+1")).toBe(
      true,
    );
    // French AZERTY: Shift+& gives 1.
    expect(matchesShortcut(keyPress({ key: "1", code: "Digit1", shiftKey: true }), "Shift+1")).toBe(
      true,
    );
  });

  test("= and + follow the printed character, whether or not the layout needs Shift for it", () => {
    expect(matchesShortcut(keyPress({ key: "=", code: "Equal" }), "=")).toBe(true);
    // German: + has its own key; UK and US: Shift+= types +.
    expect(matchesShortcut(keyPress({ key: "+", code: "BracketRight" }), "+")).toBe(true);
    expect(matchesShortcut(keyPress({ key: "+", code: "Equal", shiftKey: true }), "+")).toBe(true);
    expect(matchesShortcut(keyPress({ key: "-", code: "Slash" }), "-")).toBe(true);
  });

  test("Mod+Shift+\\ matches the backslash key even when Shift types |", () => {
    expect(
      matchesShortcut(
        keyPress({ key: "|", code: "Backslash", ctrlKey: true, shiftKey: true }),
        "Mod+Shift+\\",
      ),
    ).toBe(true);
  });

  test("named keys match by name", () => {
    expect(matchesShortcut(keyPress({ key: "Delete", code: "Delete" }), "Delete")).toBe(true);
    expect(matchesShortcut(keyPress({ key: "Enter", ctrlKey: true }), "Mod+Enter")).toBe(true);
    expect(matchesShortcut(keyPress({ key: "F2", code: "F2" }), "F2")).toBe(true);
  });
});

type LayoutCase = {
  title: string;
  press: KeyPress;
  shortcut: string;
  isMatch: boolean;
};

// Recorded key events per layout (docs/plans/archive/keyboard-layouts/coverage.md): `key` is the
// character the layout types, `code` the key's US position. Mod is Ctrl on Windows and Linux,
// Cmd (`metaKey`) on macOS.
const layoutCases: LayoutCase[] = [
  // Shift digits
  {
    title: "US Shift+1 types ! and matches Shift+1",
    press: { key: "!", code: "Digit1", shiftKey: true },
    shortcut: "Shift+1",
    isMatch: true,
  },
  {
    title: "FR Shift+1 types 1 and matches Shift+1",
    press: { key: "1", code: "Digit1", shiftKey: true },
    shortcut: "Shift+1",
    isMatch: true,
  },
  {
    title: 'DE Shift+2 types " and matches Shift+2',
    press: { key: '"', code: "Digit2", shiftKey: true },
    shortcut: "Shift+2",
    isMatch: true,
  },
  // Ctrl/Cmd digit
  {
    title: "FR Ctrl+0 types à and matches Mod+0 by position",
    press: { key: "à", code: "Digit0", ctrlKey: true },
    shortcut: "Mod+0",
    isMatch: true,
  },
  {
    title: "FR Mac Cmd+0 types à and matches Mod+0 by position",
    press: { key: "à", code: "Digit0", metaKey: true },
    shortcut: "Mod+0",
    isMatch: true,
  },
  // Ctrl/Cmd letters
  {
    title: "DE Ctrl + printed Z matches Mod+Z",
    press: { key: "z", code: "KeyY", ctrlKey: true },
    shortcut: "Mod+Z",
    isMatch: true,
  },
  {
    title: "DE Mac Cmd + printed Z matches Mod+Z",
    press: { key: "z", code: "KeyY", metaKey: true },
    shortcut: "Mod+Z",
    isMatch: true,
  },
  {
    title: "DE Ctrl + printed Y does not match Mod+Z",
    press: { key: "y", code: "KeyZ", ctrlKey: true },
    shortcut: "Mod+Z",
    isMatch: false,
  },
  {
    title: "DE Ctrl+Shift + printed Y does not match Mod+Shift+Z",
    press: { key: "Y", code: "KeyZ", ctrlKey: true, shiftKey: true },
    shortcut: "Mod+Shift+Z",
    isMatch: false,
  },
  {
    title: "FR Ctrl + printed Q does not match Mod+A",
    press: { key: "q", code: "KeyA", ctrlKey: true },
    shortcut: "Mod+A",
    isMatch: false,
  },
  {
    title: "FR Ctrl + printed A matches Mod+A",
    press: { key: "a", code: "KeyQ", ctrlKey: true },
    shortcut: "Mod+A",
    isMatch: true,
  },
  {
    title: "FR Ctrl + printed ; does not match Mod+,",
    press: { key: ";", code: "Comma", ctrlKey: true },
    shortcut: "Mod+,",
    isMatch: false,
  },
  {
    title: "RU Ctrl + я matches Mod+Z by position, since the layout has no Z",
    press: { key: "я", code: "KeyZ", ctrlKey: true },
    shortcut: "Mod+Z",
    isMatch: true,
  },
  // Character keys
  {
    title: "US Ctrl+/ matches Mod+/",
    press: { key: "/", code: "Slash", ctrlKey: true },
    shortcut: "Mod+/",
    isMatch: true,
  },
  {
    title: "DE Ctrl+Shift+7 types / and matches Mod+/",
    press: { key: "/", code: "Digit7", ctrlKey: true, shiftKey: true },
    shortcut: "Mod+/",
    isMatch: true,
  },
  {
    title: "DE Mac Cmd+Shift+7 types / and matches Mod+/",
    press: { key: "/", code: "Digit7", metaKey: true, shiftKey: true },
    shortcut: "Mod+/",
    isMatch: true,
  },
  {
    title: "FR Ctrl+Shift+: types / and matches Mod+/",
    press: { key: "/", code: "Period", ctrlKey: true, shiftKey: true },
    shortcut: "Mod+/",
    isMatch: true,
  },
  {
    title: "DE Ctrl+- does not match Mod+/",
    press: { key: "-", code: "Slash", ctrlKey: true },
    shortcut: "Mod+/",
    isMatch: false,
  },
  {
    title: "US Ctrl+Shift+/ types ? and does not match Mod+/",
    press: { key: "?", code: "Slash", ctrlKey: true, shiftKey: true },
    shortcut: "Mod+/",
    isMatch: false,
  },
  {
    title: "US Ctrl+Shift+\\ types | and matches Mod+Shift+\\",
    press: { key: "|", code: "Backslash", ctrlKey: true, shiftKey: true },
    shortcut: "Mod+Shift+\\",
    isMatch: true,
  },
  {
    title: "UK Ctrl+Shift + printed \\ left of Z matches Mod+Shift+\\",
    press: { key: "|", code: "IntlBackslash", ctrlKey: true, shiftKey: true },
    shortcut: "Mod+Shift+\\",
    isMatch: true,
  },
  {
    title: "UK Ctrl+Shift+# types ~ and matches Mod+Shift+\\",
    press: { key: "~", code: "Backslash", ctrlKey: true, shiftKey: true },
    shortcut: "Mod+Shift+\\",
    isMatch: true,
  },
  {
    title: "DE Ctrl+Shift+< types > and matches Mod+Shift+\\",
    press: { key: ">", code: "IntlBackslash", ctrlKey: true, shiftKey: true },
    shortcut: "Mod+Shift+\\",
    isMatch: true,
  },
  {
    title: "FR Ctrl+Shift+* types µ and matches Mod+Shift+\\",
    press: { key: "µ", code: "Backslash", ctrlKey: true, shiftKey: true },
    shortcut: "Mod+Shift+\\",
    isMatch: true,
  },
  {
    title: "FR Ctrl+4 types ' and matches Mod+'",
    press: { key: "'", code: "Digit4", ctrlKey: true },
    shortcut: "Mod+'",
    isMatch: true,
  },
  {
    title: "DE Ctrl + ä on the US ' key does not match Mod+'",
    press: { key: "ä", code: "Quote", ctrlKey: true },
    shortcut: "Mod+'",
    isMatch: false,
  },
  {
    title: "DE Shift+0 types = and matches =",
    press: { key: "=", code: "Digit0", shiftKey: true },
    shortcut: "=",
    isMatch: true,
  },
  {
    title: "DE + on its own key matches +",
    press: { key: "+", code: "BracketRight" },
    shortcut: "+",
    isMatch: true,
  },
  {
    title: "DE - on the US / key matches -",
    press: { key: "-", code: "Slash" },
    shortcut: "-",
    isMatch: true,
  },
  {
    title: "DE ß on the US - key does not match -",
    press: { key: "ß", code: "Minus" },
    shortcut: "-",
    isMatch: false,
  },
  {
    title: "DE dead accent on the US = key does not match =",
    press: { key: "Dead", code: "Equal" },
    shortcut: "=",
    isMatch: false,
  },
  {
    title: "FR Mac - on the US = key matches -",
    press: { key: "-", code: "Equal" },
    shortcut: "-",
    isMatch: true,
  },
  // Alt/Option
  {
    title: "US Mac Option+M types µ and matches Alt+M by position",
    press: { key: "µ", code: "KeyM", altKey: true },
    shortcut: "Alt+M",
    isMatch: true,
  },
  {
    title: "FR Win Alt + printed M matches Alt+M",
    press: { key: "m", code: "Semicolon", altKey: true },
    shortcut: "Alt+M",
    isMatch: true,
  },
  {
    title: "DE Win AltGr+M types µ and does not match Alt+M",
    press: { key: "µ", code: "KeyM", ctrlKey: true, altKey: true },
    shortcut: "Alt+M",
    isMatch: false,
  },
  {
    title: "Mac Cmd+Option+N types a dead key and matches Mod+Alt+N",
    press: { key: "Dead", code: "KeyN", metaKey: true, altKey: true },
    shortcut: "Mod+Alt+N",
    isMatch: true,
  },
  {
    title: "Win Ctrl+Alt+N matches Mod+Alt+N",
    press: { key: "n", code: "KeyN", ctrlKey: true, altKey: true },
    shortcut: "Mod+Alt+N",
    isMatch: true,
  },
  // Named keys
  {
    title: "any layout Shift+ArrowLeft matches Shift+ArrowLeft",
    press: { key: "ArrowLeft", code: "ArrowLeft", shiftKey: true },
    shortcut: "Shift+ArrowLeft",
    isMatch: true,
  },
  {
    title: "any layout Mac Cmd+Enter matches Mod+Enter",
    press: { key: "Enter", code: "Enter", metaKey: true },
    shortcut: "Mod+Enter",
    isMatch: true,
  },
];

describe("matchesShortcut on keyboard layouts", () => {
  test.each(layoutCases)("NV-09.2 $title", ({ press, shortcut, isMatch }) => {
    expect(matchesShortcut(keyPress(press), shortcut)).toBe(isMatch);
  });

  test("NV-09.2 DE Ctrl+Shift+# matches Mod+' by the typed character and Mod+Shift+\\ only by position", () => {
    const germanHash = keyPress({ key: "'", code: "Backslash", ctrlKey: true, shiftKey: true });
    expect(shortcutMatch(germanHash, "Mod+'")).toBe("key");
    expect(shortcutMatch(germanHash, "Mod+Shift+\\")).toBe("code");
  });
});
