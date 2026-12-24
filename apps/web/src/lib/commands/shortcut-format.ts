// Shows a shortcut the way the user's platform writes it: "Mod" is Cmd on macOS and Ctrl
// elsewhere (11-ui-architecture.md, Commands, menus and shortcuts).
const isApplePlatform =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.userAgent);

const appleKeyNames: Record<string, string> = {
  Mod: "⌘",
  Ctrl: "⌃",
  Shift: "⇧",
  Alt: "⌥",
  Delete: "⌫",
  Enter: "↩",
};

const otherKeyNames: Record<string, string> = {
  Mod: "Ctrl",
};

export function formatShortcut(shortcut: string): string {
  const keyNames = isApplePlatform ? appleKeyNames : otherKeyNames;
  const keys = shortcut.split("+").map((key) => keyNames[key] ?? key);
  return isApplePlatform ? keys.join("") : keys.join("+");
}
