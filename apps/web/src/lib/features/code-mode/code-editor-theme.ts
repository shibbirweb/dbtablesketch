// How the code editor looks: every color is a design token (packages/ui/src/theme.css), so it
// follows the light and the dark theme by itself. Each kind of token has a class of its own
// (CM-06.1).
import { syntaxHighlighting } from "@codemirror/language";
import type { Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { tagHighlighter, tags } from "@lezer/highlight";

export const tokenClasses = tagHighlighter([
  { tag: tags.keyword, class: "code-keyword" },
  { tag: tags.name, class: "code-name" },
  { tag: tags.typeName, class: "code-type" },
  { tag: tags.string, class: "code-string" },
  { tag: tags.number, class: "code-number" },
  { tag: tags.propertyName, class: "code-setting" },
  { tag: tags.comment, class: "code-comment" },
]);

const focusRing = { outline: "2px solid var(--ring)", outlineOffset: "-1px" };

const look = EditorView.theme({
  "&": {
    height: "100%",
    backgroundColor: "var(--card)",
    color: "var(--foreground)",
    fontSize: "13px",
  },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: "var(--font-mono)", lineHeight: "1.55" },
  ".cm-content": { caretColor: "var(--foreground)", padding: "8px 0" },
  ".cm-gutters": {
    backgroundColor: "var(--card)",
    color: "var(--muted-foreground)",
    borderRight: "1px solid var(--border)",
  },
  ".cm-lineNumbers .cm-gutterElement": { padding: "0 4px 0 12px" },
  ".cm-foldGutter .cm-gutterElement": { cursor: "pointer", padding: "0 4px" },
  ".cm-activeLine, .cm-activeLineGutter": { backgroundColor: "transparent" },
  "&.cm-focused .cm-activeLine": { backgroundColor: "var(--row-alternate)" },
  "&.cm-focused .cm-activeLineGutter": { color: "var(--foreground)" },
  ".cm-line::selection, .cm-line ::selection": {
    backgroundColor: "var(--blueprint-soft) !important",
  },
  "&.cm-focused .cm-matchingBracket": {
    backgroundColor: "var(--blueprint-soft)",
    outline: "1px solid var(--blueprint)",
  },
  "&.cm-focused .cm-nonmatchingBracket": {
    backgroundColor: "transparent",
    outline: "1px solid var(--destructive)",
  },
  ".cm-foldPlaceholder": {
    backgroundColor: "var(--muted)",
    border: "1px solid var(--border)",
    color: "var(--muted-foreground)",
    padding: "0 4px",
  },
  ".cm-searchMatch": {
    backgroundColor: "transparent",
    outline: "1px solid var(--key)",
  },
  ".cm-searchMatch.cm-searchMatch-selected": {
    backgroundColor: "var(--blueprint-soft)",
    outline: "2px solid var(--blueprint)",
  },
  ".cm-panels": { backgroundColor: "var(--card)", color: "var(--foreground)" },
  ".cm-panels.cm-panels-top": { borderBottom: "1px solid var(--border)" },
  ".cm-panel.cm-search": { padding: "6px 28px 6px 8px", fontFamily: "inherit" },
  ".cm-panel.cm-search label": { fontSize: "12px" },
  ".cm-panel.cm-search [name=close]": { color: "var(--muted-foreground)", fontSize: "18px" },
  ".cm-textfield": {
    backgroundColor: "var(--background)",
    border: "1px solid var(--input)",
    borderRadius: "calc(var(--radius) - 4px)",
    color: "var(--foreground)",
    fontSize: "12px",
  },
  ".cm-button": {
    backgroundColor: "var(--secondary)",
    backgroundImage: "none",
    border: "1px solid var(--border)",
    borderRadius: "calc(var(--radius) - 4px)",
    color: "var(--secondary-foreground)",
    fontSize: "12px",
  },
  ".cm-button:active": { backgroundImage: "none", backgroundColor: "var(--accent)" },
  ".cm-textfield:focus-visible, .cm-button:focus-visible": focusRing,
  ".cm-panel.cm-search [name=close]:focus-visible": focusRing,
  // The list of autocomplete (CM-06.2), as the app's menus look.
  ".cm-tooltip.cm-tooltip-autocomplete": {
    backgroundColor: "var(--popover)",
    border: "1px solid var(--border)",
    borderRadius: "calc(var(--radius) - 2px)",
    color: "var(--popover-foreground)",
    padding: "4px",
  },
  ".cm-tooltip.cm-tooltip-autocomplete > ul": { fontFamily: "var(--font-mono)", fontSize: "12px" },
  ".cm-tooltip.cm-tooltip-autocomplete > ul > li": {
    borderRadius: "calc(var(--radius) - 4px)",
    padding: "3px 8px",
  },
  ".cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]": {
    backgroundColor: "var(--accent)",
    color: "var(--accent-foreground)",
  },
  ".cm-completionDetail": {
    color: "var(--muted-foreground)",
    fontFamily: "var(--font-sans)",
    fontStyle: "normal",
    marginLeft: "12px",
  },
  ".code-keyword": { color: "var(--code-keyword)", fontWeight: "600" },
  ".code-name": { color: "var(--code-name)" },
  ".code-number": { color: "var(--code-number)" },
  // After the numbers, so the ones in `decimal(12, 2)` look like the type they belong to.
  ".code-type": { color: "var(--code-type)" },
  ".code-string": { color: "var(--code-string)" },
  ".code-setting": { color: "var(--code-setting)" },
  ".code-comment": { color: "var(--code-comment)", fontStyle: "italic" },
});

export const codeEditorTheme: Extension = [look, syntaxHighlighting(tokenClasses)];
