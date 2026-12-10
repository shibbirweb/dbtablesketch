# Shortcut coverage on four keyboard layouts (NV-09.2)

Written by part 1 (2026-12-11). Parts 2 and 3 fill the Result column of the summary.

How to read it:

- Layouts: US (QWERTY ANSI), UK (QWERTY ISO), DE (German QWERTZ T1), FR (French AZERTY). "Win" is the Windows and Linux layout, "Mac" the macOS one; they differ for DE and FR punctuation.
- An event is written `key` / `code` plus modifiers (`Mod` is `ctrlKey` on Windows and Linux, `metaKey` on macOS). `code` names the physical key by its US position (UI Events code spec), `key` is the character the layout types with the pressed modifiers.
- Windows reports AltGr as `ctrlKey` and `altKey` both true, so a character typed with AltGr (DE `\` `{` `|`, FR `\` `@` `|`) can never match a shortcut without Alt: those layouts reach such shortcuts only through the `code` fallback.
- "Today, real" was measured: a throwaway Bun test fed every event below to `matchesShortcut` in the real page's registration order (`apps/web/src/lib/commands/editor-commands.ts`), first match wins as in `CommandRegistry.runShortcut` (`command-registry.ts:138`). "Today, preview" was read from the preview's own handler (`features/design-preview/preview-editor.svelte:622` to `:820`).
- The preview does not use `matchesShortcut`: it matches by hand in `handleShortcut` and `runCanvasKey` (only `isInMenuOrDialog` and `isTyping` come from `shortcuts.ts`). The README's rule that the preview "registers its own commands through the same matcher" does not hold; see Q1.

## Summary

| Id | Group | Shortcuts (both pages unless noted) | Today, real | Today, preview | Gap | Planned in | Result |
|---|---|---|---|---|---|---|---|
| G1 | Plain letters | `T`, `N`, `F`, `V`, `H` | works on all four (key) | works on all four (key) | none | - | part 2: unchanged on the real page; Russian letters now reach letter shortcuts by position |
| G2 | Ctrl/Cmd letters | `Mod+O`, `Mod+I`, `Mod+E`, `Mod+S`, `Mod+Shift+S`, `Mod+Z`, `Mod+Shift+Z`, `Mod+Y` (redo), `Mod+G`, `Mod+X`, `Mod+C`, `Mod+V`, `Mod+D`, `Mod+A`, `Mod+F`, `Mod+K` (palette, by hand on both pages) | printed key works, but the code fallback also fires on the wrong letter: DE `Ctrl+Y` undoes (X1), FR `Ctrl+Q` selects all (X2) | works on all four (key) | X1, X2 | part 2 | part 2: X1 and X2 closed on the real page (DE Ctrl/Cmd+Y redoes, FR Ctrl/Cmd+Q and Ctrl/Cmd+; do nothing), unit tests NV-09.2 |
| G3 | Ctrl/Cmd digit | `Mod+0` | works on all four (FR `à` / `Digit0` through the code fallback) | FR fails: checks `key === "0"` (X3) | X3 (preview) | Q1 | part 2: real page unchanged and tested (FR `à` by position); X3 stays on the preview (D4) |
| G4 | Shift digits | `Shift+1`, `Shift+2` | works on all four (key or `Digit1`/`Digit2`) | works on all four (`code`) | none | - | part 2: unchanged, tested on US, FR, DE |
| G5 | Alt/Option | `Alt+M`, `Mod+Alt+N` | works on US, UK, DE (code); FR `Alt` + printed `M` fails, the `,` key works (X4) | same as real for `Alt+M`; `Mod+Alt+N` has no key handler, menu only (X5) | X4, X5 (preview) | part 2 (X4 Win/Linux), Q3 (X4 Mac), Q1 (X5) | part 2: X4 closed on Windows and Linux (Alt matches the letter or the position); X4 Mac kept as decided (D6); X5 stays on the preview (D4) |
| G6 | Character keys | `=`, `+` (real: extra of zoom in; preview: by hand), `-`, `Mod+/`, `Mod+Shift+\`, `Mod+'`, `Mod+,` | `=` `+` `-` `Mod+,` work; DE `Ctrl+-` opens the shortcuts sheet and blocks the browser's zoom out (X6); UK printed `\` key fails (X7); DE `Ctrl+Shift+#` matches both `Mod+'` and `Mod+Shift+\` (X8); DE has no way to `Mod+Shift+\` except that collision (X9) | `=` `+` `-` `Mod+/` `Mod+,` work; UK printed `\` fails (X7); DE `Ctrl+Shift+#` toggles the panel, so `Mod+'` is unreachable on DE (X8) | X6 to X9 | part 2 (real), Q1 (preview), Q2 | part 2: X6 to X9 closed on the real page (DE Ctrl/Cmd+- and US Ctrl/Cmd+? do nothing, UK printed `\` and DE Ctrl/Cmd+Shift+< toggle the panel, DE Ctrl/Cmd+Shift+# adds an index whatever the order); also DE `ß`, `´` and Ctrl/Cmd+`ä` no longer reach `-`, `=` and `Mod+'` (D7); the preview keeps X7 and X8 (D4) |
| G7 | Named keys | `Delete`, `Backspace`, `Escape`, `F2`, `F11`, `Mod+Enter`, arrows, `Shift`+arrows; canvas pan `Space` (by `code`, `canvas-view.svelte:2092`, not a registry shortcut) | works on all four (named keys do not depend on the layout) | same | none | - | part 2: unchanged, tested (Mac Cmd+Enter, Shift+ArrowLeft) |

## Gaps

| Id | Layout | Press | Event | Today, real | Should be | Planned in |
|---|---|---|---|---|---|---|
| X1 | DE Win and Mac | Ctrl/Cmd + printed `Y` | `y` / `KeyZ`, Mod | `Mod+Z` (undo): no key match, then the code fallback finds `KeyZ`, and undo is registered before redo's `Mod+Y` | `Mod+Y` (redo) | part 2 |
| X1 | DE | Ctrl/Cmd+Shift + printed `Y` | `Y` / `KeyZ`, Mod, Shift | `Mod+Shift+Z` (redo) | nothing | part 2 |
| X2 | FR Win and Mac | Ctrl/Cmd + printed `Q` | `q` / `KeyA`, Mod | `Mod+A` (select all) | nothing | part 2 |
| X2 | FR | Ctrl/Cmd + printed `W` | `w` / `KeyZ`, Mod | `Mod+Z` (undo; on Windows and Linux the browser closes the tab first) | nothing | part 2 |
| X2 | FR | Ctrl/Cmd + printed `;` | `;` / `Comma`, Mod | `Mod+,` (settings) | nothing | part 2 |
| X3 | FR Win and Mac | Ctrl/Cmd + `à 0` | `à` / `Digit0`, Mod | `Mod+0` (works) | `Mod+0` | Q1 (preview fails) |
| X4 | FR Win and Linux | Alt + printed `M` | `m` / `Semicolon`, Alt | nothing (`Alt+M` matches `KeyM` only, the `,` key on AZERTY) | `Alt+M` | part 2 |
| X4 | FR Mac | Option + printed `M` | `µ` (verify) / `Semicolon`, Alt | nothing | `Alt+M` | Q3 |
| X5 | all | Ctrl/Cmd+Alt/Option+N on the preview | `n`, `˜` or `Dead` (verify) / `KeyN`, Mod, Alt | real page: `Mod+Alt+N` works on all four | same on the preview | Q1 |
| X6 | DE Win and Mac | Ctrl/Cmd + `-` (the `-_` key) | `-` / `Slash`, Mod | `Mod+/` through the code fallback (opens the sheet, `worksWhileTyping`, and cancels the browser's zoom out) | nothing | part 2 |
| X6 | FR Win | Ctrl + `! §` | `!` / `Slash`, Mod | `Mod+/` | nothing | part 2 |
| X6 | US, UK | Ctrl/Cmd+Shift+`/` | `?` / `Slash`, Mod, Shift | `Mod+/` (the preview does not) | nothing, as the preview | part 2 |
| X7 | UK Win | Ctrl+Shift + printed `\` (left of `Z`) | `\|` / `IntlBackslash`, Mod, Shift | nothing (fallback knows only `Backslash`) | `Mod+Shift+\` | part 2 (real), Q1 (preview) |
| X8 | DE Win and Mac | Ctrl/Cmd+Shift + `# '` | `'` / `Backslash`, Mod, Shift | `Mod+'` (add index) by key; `Mod+Shift+\` also matches by code, `Mod+'` wins only by registration order | `Mod+'` by key, before any code match | part 2, Q2 |
| X9 | DE Win and Mac | `\` is AltGr+`ß` (Win) or Option+Shift+7 (Mac) | Win `\` or `ß` / `Minus`, Mod, Alt, Shift; Mac Alt set too | nothing (Alt set) | `Mod+Shift+\` through another key: the `< > \|` key (`IntlBackslash`), which carries `\|`, the shifted `\` of US | part 2, Q2 |

## Key events per group

Sources for every value are listed at the end. Mac values that come from Apple's layouts rather than from the Windows key maps are marked (verify): part 3 dispatches them as recorded events (D3), and a person on a Mac may confirm them.

### G1 Plain letters (`T`, `N`, `F`, `V`, `H`)

| Layout | Event | Today, real | Today, preview |
|---|---|---|---|
| US, UK | `t` / `KeyT` | match (key) | match (key) |
| DE | `t` / `KeyT` (QWERTZ moves only `Y` and `Z`) | match | match |
| FR | `t` / `KeyT` (AZERTY moves `A Q Z W M`; `T N F V H` stay) | match | match |
| any, Caps Lock | `T` / `KeyT` | match (case ignored) | match |
| any, Shift | `T` / `KeyT`, Shift | no match (correct) | runs (`runCanvasKey` lower-cases and ignores Shift) |

### G2 Ctrl/Cmd letters

| Layout | Press | Event | Today, real | Today, preview |
|---|---|---|---|---|
| US, UK | Ctrl/Cmd+Z | `z` / `KeyZ`, Mod | `Mod+Z` | undo |
| DE | Ctrl/Cmd + printed `Z` | `z` / `KeyY`, Mod | `Mod+Z` (key) | undo |
| DE | Ctrl/Cmd + printed `Y` | `y` / `KeyZ`, Mod | `Mod+Z` (X1) | redo |
| DE | Ctrl/Cmd+Shift + printed `Z` | `Z` / `KeyY`, Mod, Shift | `Mod+Shift+Z` | redo |
| FR | Ctrl/Cmd + printed `A` | `a` / `KeyQ`, Mod | `Mod+A` (key) | select all |
| FR | Ctrl/Cmd + printed `Q` | `q` / `KeyA`, Mod | `Mod+A` (X2) | nothing |
| FR | Ctrl/Cmd + printed `Z` | `z` / `KeyW`, Mod | `Mod+Z` (key) | undo |
| any, macOS | Cmd+Shift+letter | `z` or `Z` (Chrome may report lower case with Cmd held, verify) / `KeyZ`, Meta, Shift | match (case ignored) | match (lower-cases) |

### G3 Ctrl/Cmd digit (`Mod+0`)

| Layout | Event | Today, real | Today, preview |
|---|---|---|---|
| US, UK, DE | `0` / `Digit0`, Mod | match (key) | match |
| FR Win and Mac | `à` / `Digit0`, Mod (the digit needs Shift on AZERTY) | match (code fallback) | no match (X3) |

### G4 Shift digits (`Shift+1`, `Shift+2`)

| Layout | Event | Today, real | Today, preview |
|---|---|---|---|
| US | `!` / `Digit1`, Shift; `@` / `Digit2`, Shift | match (code fallback) | match (`code`) |
| UK | `!` / `Digit1`, Shift; `"` / `Digit2`, Shift | match | match |
| DE | `!` / `Digit1`, Shift; `"` / `Digit2`, Shift | match | match |
| FR Win and Mac | `1` / `Digit1`, Shift; `2` / `Digit2`, Shift (unshifted the keys type `&` and `é`) | match (key) | match |

Settled: on AZERTY `Shift+1` is Shift plus the key printed `1 &`, which types `1`. That is both the printed character and the US position, so there is no question left.

### G5 Alt/Option (`Alt+M`, `Mod+Alt+N`)

| Layout | Press | Event | Today, real | Today, preview |
|---|---|---|---|---|
| US, UK, DE Win | Alt+M | `m` / `KeyM`, Alt | match (code) | match (`code`) |
| US, UK Mac | Option+M | `µ` / `KeyM`, Alt | match (code) | match |
| DE Mac | Option+M | `µ` (verify) / `KeyM`, Alt | match | match |
| DE Win | AltGr+M | `µ` / `KeyM`, Ctrl, Alt | no match (correct: AltGr is not Alt+M) | no match |
| FR Win | Alt + printed `M` | `m` / `Semicolon`, Alt | no match (X4) | no match |
| FR Win | Alt + printed `,` | `,` / `KeyM`, Alt | match (code) | match |
| FR Mac | Option + printed `M` | `µ` (verify) / `Semicolon`, Alt | no match (X4, Q3) | no match |
| any Win and Linux | Ctrl+Alt+N | `n` / `KeyN`, Ctrl, Alt (no layout here has an AltGr character on `N`) | match (code) | no handler (X5) |
| any Mac | Cmd+Option+N | `˜` or `Dead` (verify) / `KeyN`, Meta, Alt | match (code) | no handler (X5) |

### G6 Character keys

| Shortcut | Layout | Press | Event | Today, real | Today, preview |
|---|---|---|---|---|---|
| `=` | US, UK | `=` | `=` / `Equal` | match | match |
| `=` | DE Win and Mac | Shift+`0` | `=` / `Digit0`, Shift | match (Shift ignored) | match |
| `=` | FR Win | `=` | `=` / `Equal` | match | match |
| `=` | FR Mac | `=` | `=` / `Slash` (verify) | match (key) | match |
| `+` | US, UK | Shift+`=` | `+` / `Equal`, Shift | match (`+`) | match |
| `+` | DE | `+` | `+` / `BracketRight` | match | match |
| `+`, `-` | any | numpad | `+` / `NumpadAdd`, `-` / `NumpadSubtract` | match (key) | match |
| `-` | US, UK | `-` | `-` / `Minus` | match | match |
| `-` | DE Win and Mac | `-` | `-` / `Slash` | match (key) | match |
| `-` | FR Win | `-` (on `6`) | `-` / `Digit6` | match (key) | match |
| `-` | FR Mac | `-` | `-` / `Equal` (verify) | match (key) | match |
| `Mod+/` | US, UK | Ctrl/Cmd+`/` | `/` / `Slash`, Mod | match | match |
| `Mod+/` | DE Win and Mac | Ctrl/Cmd+Shift+`7` | `/` / `Digit7`, Mod, Shift (Mac verify) | match (Shift ignored) | match |
| `Mod+/` | FR Win and Mac | Ctrl/Cmd+Shift+`:` | `/` / `Period`, Mod, Shift (Mac verify) | match | match |
| `Mod+/` | DE | Ctrl/Cmd+`-` | `-` / `Slash`, Mod | wrong match (X6) | nothing |
| `Mod+/` | US, UK | Ctrl/Cmd+Shift+`/` | `?` / `Slash`, Mod, Shift | match (X6) | nothing |
| `Mod+Shift+\` | US | Ctrl/Cmd+Shift+`\` | `\|` / `Backslash`, Mod, Shift | match (code fallback) | match (`code`) |
| `Mod+Shift+\` | UK Win | Ctrl+Shift + printed `\` | `\|` / `IntlBackslash`, Mod, Shift | no match (X7) | no match |
| `Mod+Shift+\` | UK Win | Ctrl+Shift+`#` | `~` / `Backslash`, Mod, Shift | match (code) | match |
| `Mod+Shift+\` | UK Mac | Cmd+Shift+`\` | `\|` / `Backslash`, Meta, Shift (verify) | match | match |
| `Mod+Shift+\` | DE Win and Mac | Ctrl/Cmd+Shift+`#` | `'` / `Backslash`, Mod, Shift | `Mod+'` first (X8) | toggles the panel (X8) |
| `Mod+Shift+\` | DE Win and Mac | Ctrl/Cmd+Shift+`<` | `>` / `IntlBackslash`, Mod, Shift (Mac: Chrome may report `Backquote` on ISO keyboards, verify) | no match (X9) | no match |
| `Mod+Shift+\` | FR Win | Ctrl+Shift+`* µ` | `µ` / `Backslash`, Mod, Shift | match (code) | match |
| `Mod+'` | US, UK | Ctrl/Cmd+`'` | `'` / `Quote`, Mod | match | match |
| `Mod+'` | DE Win and Mac | Ctrl/Cmd+Shift+`#` | `'` / `Backslash`, Mod, Shift | match (Shift ignored), X8 | unreachable (X8) |
| `Mod+'` | FR Win and Mac | Ctrl/Cmd+`4 '` | `'` / `Digit4`, Mod | match (key) | match |
| `Mod+,` | US, UK, DE | Ctrl/Cmd+`,` | `,` / `Comma`, Mod | match | match |
| `Mod+,` | FR Win and Mac | Ctrl/Cmd+`,` | `,` / `KeyM`, Mod | match (key) | match |
| `Mod+,` | FR | Ctrl/Cmd+`;` | `;` / `Comma`, Mod | wrong match (X2) | nothing |

No `;` shortcut is registered on either page. The preview's `Mod+'` and `Mod+/` checks do not look at Shift, the same as the real matcher's "punctuation without an explicit Shift ignores Shift".

### G7 Named keys

`Delete`, `Backspace`, `Escape`, `Enter`, `F2`, `F11` and the arrows report the same `key` on every layout, so they match by name on both pages. On a Mac keyboard the key labelled delete reports `Backspace` and fn+delete reports `Delete`; both are registered (`edit.delete` with `extraShortcuts: ["Backspace"]`). `Space` (hold to pan) matches on `code` in `canvas-view.svelte`, which is right for every layout.

## For part 2

The matcher changes, smallest first. A throwaway prototype of exactly these rules gave the wanted result for every case in the table below (`~/prefetch/dbtablesketch/keyboard-layouts/probe/proposal-probe.test.ts`, not committed). Files: `apps/web/src/lib/commands/shortcuts.ts`, `shortcuts.test.ts`, `command-registry.ts` and `command-registry.test.ts`.

1. `\` falls back to two codes: `Backslash` and `IntlBackslash` (`codesByKey` maps a key to a list of codes). Closes X7 and, with step 4, X9.
2. The `code` fallback (no Alt) only applies when the layout cannot type the key: `event.key` is not a printable ASCII character (FR `à`, a non-Latin layout's letters), or the shortcut has Shift, its key is not a letter and `event.key` is not a letter (US `!` for `Shift+1`, `|` for `Mod+Shift+\`). A Latin letter or printable punctuation that does not match is never a fallback. Closes X1, X2, X6.
   Part 2 narrowed the first half (D7): the non-Latin fallback applies to letter and digit shortcuts only, since German types `ß` on `Minus`, a dead accent on `Equal` and `ä` on `Quote`, and those must not zoom or add an index.
3. Alt shortcuts match on `event.key` (a letter, case ignored) or on `event.code`. On Windows and Linux Alt does not change the character, so FR Alt + printed `M` matches; on macOS Option does, so the code still matches. Closes X4 on Windows and Linux.
4. Key matches win over code matches across all commands. `shortcuts.ts` exports `shortcutMatch(event, shortcut): "key" | "code" | "none"` and keeps `matchesShortcut` as `shortcutMatch(...) !== "none"`; `CommandRegistry.runShortcut` looks for a command matched by key first, then one matched by code. Closes X8 (DE `Ctrl+Shift+#` is `Mod+'`, as printed) and leaves DE `Ctrl+Shift+<` for the panel (X9). The presentation loop in `diagram-editor.svelte:899` only checks the zoom and fit keys, which cannot collide; it may keep `matchesShortcut`.

Unit test cases, each `test("NV-09.2 ...")` with the layout in the title. `Mod` below is `ctrlKey`; one case per group also with `metaKey`. "Order" means the case goes through `CommandRegistry.runShortcut` with both commands registered in the real page's order.

| Layout | Event (`key` / `code`, modifiers) | Shortcut list | Expected |
|---|---|---|---|
| US | `!` / `Digit1`, Shift | `Shift+1` | match |
| FR | `1` / `Digit1`, Shift | `Shift+1` | match |
| DE | `"` / `Digit2`, Shift | `Shift+2` | match |
| FR | `à` / `Digit0`, Mod | `Mod+0` | match |
| DE | `z` / `KeyY`, Mod | `Mod+Z` | match |
| DE | `y` / `KeyZ`, Mod | `Mod+Z`, `Mod+Y` (order) | `Mod+Y` only |
| DE | `Y` / `KeyZ`, Mod, Shift | `Mod+Shift+Z` | no match |
| FR | `q` / `KeyA`, Mod | `Mod+A` | no match |
| FR | `a` / `KeyQ`, Mod | `Mod+A` | match |
| FR | `;` / `Comma`, Mod | `Mod+,` | no match |
| RU (non-Latin) | `я` / `KeyZ`, Mod | `Mod+Z` | match (code) |
| US | `/` / `Slash`, Mod | `Mod+/` | match |
| DE | `/` / `Digit7`, Mod, Shift | `Mod+/` | match |
| FR | `/` / `Period`, Mod, Shift | `Mod+/` | match |
| DE | `-` / `Slash`, Mod | `Mod+/` | no match |
| US | `?` / `Slash`, Mod, Shift | `Mod+/` | no match |
| US | `\|` / `Backslash`, Mod, Shift | `Mod+Shift+\` | match |
| UK | `\|` / `IntlBackslash`, Mod, Shift | `Mod+Shift+\` | match |
| UK | `~` / `Backslash`, Mod, Shift | `Mod+Shift+\` | match |
| DE | `'` / `Backslash`, Mod, Shift | `Mod+'`, `Mod+Shift+\` (order, also reversed) | `Mod+'` only |
| DE | `>` / `IntlBackslash`, Mod, Shift | `Mod+Shift+\` | match |
| FR | `µ` / `Backslash`, Mod, Shift | `Mod+Shift+\` | match |
| FR | `'` / `Digit4`, Mod | `Mod+'` | match |
| DE | `=` / `Digit0`, Shift | `=` | match |
| DE | `+` / `BracketRight` | `+` | match |
| DE | `-` / `Slash` | `-` | match |
| FR Mac | `-` / `Equal` | `-` | match |
| US Mac | `µ` / `KeyM`, Alt | `Alt+M` | match |
| FR Win | `m` / `Semicolon`, Alt | `Alt+M` | match |
| DE Win | `µ` / `KeyM`, Ctrl, Alt (AltGr) | `Alt+M` | no match |
| Mac | `Dead` / `KeyN`, Meta, Alt | `Mod+Alt+N` | match |
| any | `ArrowLeft` / `ArrowLeft`, Shift | `Shift+ArrowLeft` | match |

## For part 3

Each case dispatches a `keydown` on the canvas (`new KeyboardEvent("keydown", { key, code, ctrlKey, shiftKey, altKey, bubbles: true })`), since Playwright's `keyboard.press` types with a US layout. On both pages unless the case says real page only; the real-page-only cases are preview gaps (Q1).

1. DE `Ctrl+Shift+7`: `/` / `Digit7`, Ctrl, Shift opens the keyboard shortcuts sheet. Both pages.
2. FR `Shift+1`: `1` / `Digit1`, Shift fits the diagram to the view (the viewport changes). Both pages.
3. DE `-` and `=`: `-` / `Slash` zooms out, then `=` / `Digit0`, Shift zooms in. Both pages.
4. macOS `Option+M`: `µ` / `KeyM`, Alt toggles the minimap. Both pages.
5. DE `Ctrl+Y` after an undo: `y` / `KeyZ`, Ctrl redoes (the undone table comes back), and DE `Ctrl+-`: `-` / `Slash`, Ctrl does not open the shortcuts sheet. Real page only (the preview passes the first half by hand).
6. UK `Ctrl+Shift+\`: `|` / `IntlBackslash`, Ctrl, Shift toggles the left panel. Real page only (X7 on the preview).

Result (part 3, 2026-12-11): all six cases are in `apps/web/tests/e2e/navigation-keyboard-layouts.spec.ts` as `NV-09.2 ...` tests; 1 to 4 on both pages, 5 and 6 on the real page only (G2, G4, G5, G6 end to end).

## Questions

- Q1 (for the owner, through the adviser): the preview matches keys by hand and has its own layout gaps: X3 (FR `Ctrl/Cmd+à`), X4, X5 (`Mod+Alt+N` has no key handler), X7 (UK printed `\`) and X8 (DE `Ctrl/Cmd+Shift+#` toggles the panel, so `Mod+'` is unreachable on DE). The rules say the preview is never changed without the owner. Recommended: part 2 changes the real page's matcher only; part 3 runs the cases both pages pass on both pages and the rest on the real page only (as listed above); a follow-up with the owner's approval moves the preview's `handleShortcut` onto `matchesShortcut`, so both pages match keys the same way.
- Q2: on DE, `Ctrl/Cmd+Shift+#` types `'`, and `#` sits where US has `\`. Which wins, `Mod+'` (add index, the printed character) or `Mod+Shift+\` (toggle the left panel, the US position)? The preview picks the panel. Recommended: the printed character wins (`Mod+'`), as 11-ui-architecture.md decides for character keys, and DE reaches the panel toggle with `Ctrl/Cmd+Shift+<` (the key that prints `|`).
- Q3: FR on macOS: Option + printed `M` reports `code` `Semicolon` and a typed character, not `m`, so only Option + the `,` key (`KeyM`) toggles the minimap. 11-ui-architecture.md decides that Alt/Option shortcuts match on `event.code`, so this is the decided behavior. Recommended: keep it and record it; reading the layout through `navigator.keyboard.getLayoutMap()` works only in Chromium browsers and makes the matcher wait for a promise.

## Sources

- W3C, UI Events KeyboardEvent code Values: `Backslash` is US `\|` and the ISO key left of Enter (UK `#~`, DE `#'`); `IntlBackslash` is the ISO key left of `Z` (UK `\|`). https://www.w3.org/TR/uievents-code/
- kbdlayout.info, German (KBDGR.DLL): `/` on Shift+7, `\` on AltGr+ß, `'` on Shift+#, `<>|` left of `Y`, `-` on the `Slash` position, `+` on `BracketRight`, `=` on Shift+0, `µ` on AltGr+M. https://kbdlayout.info/kbdgr/
- kbdlayout.info, French (KBDFR.DLL): digit row `& é " ' ( - è _ ç à` with digits on Shift, `\` on AltGr+8, `'` on `Digit4`, `-` on `Digit6`, `=` on `Equal`, `,` on `KeyM`, `M` on `Semicolon`, `/` on Shift+`:` (`Period`), `* µ` on `Backslash`. https://kbdlayout.info/kbdfr/
- kbdlayout.info, United Kingdom (KBDUK.DLL): `\|` left of `Z` (`IntlBackslash`), `#~` left of Enter (`Backslash`), `"` on Shift+2, `'@` on `Quote`. https://kbdlayout.info/kbduk/
- Wikipedia, AZERTY (Apple section: Apple uses one AZERTY for France and Belgium, with different `@` and `€` places than Windows). https://en.wikipedia.org/wiki/AZERTY
- Mac layouts (DE, FR, UK on macOS), Chrome's `key` with Cmd held and the ISO `IntlBackslash`/`Backquote` swap: not confirmed from a published source here, marked (verify) above.
