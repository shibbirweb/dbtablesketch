// Registry shortcuts match on every keyboard layout (11-ui-architecture.md, Commands, menus and
// shortcuts): Alt shortcuts on `event.code`, character keys on `event.key` with `event.code` as
// the fallback when a modifier changes the character, and only text fields count as typing.
import { describe, expect, test } from "vitest";

import { matchesShortcut } from "./shortcuts.ts";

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
