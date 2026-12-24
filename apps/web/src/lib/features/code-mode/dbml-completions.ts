// What the code editor offers at the cursor (CM-06.2): the keywords of blocks, the settings between
// `[ ]`, tables and columns where a relationship or a group names them, and types with the text's
// enums. The place is read from the words before the cursor on its line and the block around it, so
// a mistake elsewhere takes nothing away. Part of the code editor's own chunk (CM-01.4).
import type { Completion, CompletionContext, CompletionSource } from "@codemirror/autocomplete";
import { ensureSyntaxTree, syntaxTree } from "@codemirror/language";
import type { EditorState } from "@codemirror/state";
import type { SyntaxNode, Tree } from "@lezer/common";

import { columnsOf, dbmlNames, unquoted, type NamedTable, type WrittenName } from "./dbml-names.ts";

/** A type of the diagram's dialect; one that is not listed is offered once its letters are typed. */
export type OfferedType = { name: string; description: string; isListed: boolean };

/** Reading the rest of a long text for its names takes no longer than this at a key. */
const readingMilliseconds = 20;

const nameSource = String.raw`(?:"(?:\\.|[^"\\])*"|[\p{L}\p{M}_][\p{L}\p{M}\p{N}_]*)`;
/** The name being written at the cursor, with a quote that may still be open. */
const partialSource = String.raw`(?:"(?:\\.|[^"\\])*"?|[\p{L}\p{M}\p{N}_]*)`;
const pathAtCursor = new RegExp(`((?:${nameSource}\\s*\\.\\s*)*)(${partialSource})$`, "u");
const columnListAtCursor = new RegExp(
  `((?:${nameSource}\\s*\\.\\s*)+)\\((?:\\s*${nameSource}\\s*,)*\\s*(${partialSource})$`,
  "u",
);
const typeAtCursor = new RegExp(
  `^\\s*${nameSource}\\s+((?:${nameSource}\\.)*${partialSource})$`,
  "u",
);
const nameInPath = new RegExp(nameSource, "gu");
const relationshipStart = new RegExp(
  `^\\s*ref\\b\\s*(?:${nameSource})?\\s*(?:\\[[^\\]]*\\])?\\s*:`,
  "iu",
);
const sideStart = /(?:^|[:<>-]\??)\s*$/;

const topKeywords: Completion[] = [
  { label: "Table", apply: "Table ", detail: "a table" },
  { label: "Ref", apply: "Ref: ", detail: "a relationship" },
  { label: "Enum", apply: "Enum ", detail: "a type with named values" },
  { label: "TableGroup", apply: "TableGroup ", detail: "a group of tables" },
  { label: "Note", apply: "Note ", detail: "a sticky note" },
  { label: "Records", apply: "Records ", detail: "rows of a table" },
  { label: "Project", apply: "Project ", detail: "the diagram's name and note" },
];
const tableKeywords: Completion[] = [
  { label: "indexes", apply: "indexes ", detail: "the table's indexes" },
  { label: "checks", apply: "checks ", detail: "the table's checks" },
  { label: "Note", apply: "Note: ", detail: "the table's comment" },
];

const setting = (label: string, detail: string, apply = label): Completion => ({
  label,
  detail,
  apply,
});
const note = setting("note", "a comment", "note: ");
const color = setting("color", "a color", "color: ");
const settingsByOwner = {
  Column: [
    setting("pk", "primary key"),
    setting("not null", "a value is required"),
    setting("null", "may be empty"),
    setting("unique", "no value twice"),
    setting("increment", "counts up by itself"),
    setting("default", "the value when none is given", "default: "),
    setting("check", "a condition, as `price > 0`", "check: "),
    setting("ref", "a relationship", "ref: "),
    note,
  ],
  Index: [
    setting("pk", "primary key"),
    setting("unique", "no value twice"),
    setting("name", "the index's name", "name: "),
    setting("type", "how it is stored", "type: "),
    note,
  ],
  Check: [setting("name", "the check's name", "name: ")],
  Relationship: [
    setting("delete", "when the other row is deleted", "delete: "),
    setting("update", "when the other key changes", "update: "),
    color,
  ],
  Table: [setting("headercolor", "the table's color", "headercolor: "), note],
  TableGroup: [color, note],
  EnumValue: [note],
} satisfies Record<string, Completion[]>;
type SettingsOwner = keyof typeof settingsByOwner;

const actions = ["cascade", "restrict", "set null", "set default", "no action"];
const settingValues: Record<string, string[]> = {
  delete: actions,
  update: actions,
  type: ["btree", "hash"],
};

/** What owns the settings in the body of each kind of block. */
const ownerInBody: Record<string, SettingsOwner> = {
  table: "Column",
  tablepartial: "Column",
  indexes: "Index",
  checks: "Check",
  ref: "Relationship",
  enum: "EnumValue",
};
const ownerByKeyword: Record<string, SettingsOwner> = {
  table: "Table",
  tablegroup: "TableGroup",
  ref: "Relationship",
};
const textNodes = new Set(["String", "LineComment", "BlockComment", "Expression", "FrontMatter"]);

type Offer = {
  /** Where the words to replace start, counted from the line's start. */
  from: number;
  typed: string;
  options: Completion[];
};

/** A block that is longer is not looked through at every key. */
const mostLinesOfBlock = 2000;

/**
 * The keyword of the innermost block the cursor is in, null between blocks. Read from the braces
 * above and not from the syntax tree, where an unfinished line takes the next block along.
 */
function blockAround(state: EditorState, position: number): string | null {
  const cursorLine = state.doc.lineAt(position);
  let depth = 0;
  for (
    let number = cursorLine.number;
    number > Math.max(0, cursorLine.number - mostLinesOfBlock);
    number--
  ) {
    const { text } = state.doc.line(number);
    const shown = number === cursorLine.number ? text.slice(0, position - cursorLine.from) : text;
    const code = withoutTexts(shown).replace(/\/\/.*$/, "");
    for (let index = code.length - 1; index >= 0; index--) {
      if (code[index] === "}") {
        depth += 1;
      } else if (code[index] === "{") {
        if (depth === 0) {
          // The brace may stand on a line of its own.
          const header =
            code.slice(0, index).trim() || state.doc.line(Math.max(1, number - 1)).text;
          return /^\s*(\p{L}+)/u.exec(header)?.[1]?.toLowerCase() ?? "";
        }
        depth -= 1;
      }
    }
  }
  return null;
}

/** Where the `[` of the settings the cursor is in stands, strings and comments left out. */
function openSettings(state: EditorState, position: number, tree: Tree): number | null {
  const line = state.doc.lineAt(position);
  for (
    let around: SyntaxNode | null = tree.resolveInner(position, -1);
    around;
    around = around.parent
  ) {
    if (around.name === "Settings") {
      const isClosed = around.to <= position && state.sliceDoc(around.to - 1, around.to) === "]";
      if (!isClosed) {
        return around.from;
      }
    }
  }
  const before = withoutTexts(line.text.slice(0, position - line.from));
  const start = before.lastIndexOf("[");
  return start > before.lastIndexOf("]") ? line.from + start : null;
}

/** The text with its strings, quoted names and expressions blanked out, at the same length. */
function withoutTexts(text: string): string {
  return text.replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/g, (found) =>
    "_".repeat(found.length),
  );
}

function pathNames(written: string): string[] {
  return [...written.matchAll(nameInPath)].map(([name]) => unquoted(name));
}

const writtenPath = (path: readonly WrittenName[]) => path.map(({ written }) => written).join(".");
const shownPath = (path: readonly WrittenName[]) => path.map(({ name }) => name).join(".");

/** The table a name in the text means: by its schema, its alias, or as the only one of its name. */
function tableOf(tables: readonly NamedTable[], path: readonly string[]): NamedTable | undefined {
  const name = path.at(-1);
  if (path.length > 1) {
    const schemaName = path.at(-2);
    return tables.find((table) => {
      const [first, second] = table.path;
      return second
        ? first!.name === schemaName && second.name === name
        : schemaName === "public" && first!.name === name;
    });
  }
  return (
    tables.find((table) => table.path.length === 1 && table.path[0]!.name === name) ??
    tables.find((table) => table.alias?.name === name) ??
    tables.find((table) => table.path.at(-1)!.name === name)
  );
}

function tableOptions(tables: readonly NamedTable[]): Completion[] {
  return tables.flatMap(({ path, alias }) => [
    { label: shownPath(path), apply: writtenPath(path), detail: "table" },
    ...(alias ? [{ label: alias.name, apply: alias.written, detail: shownPath(path) }] : []),
  ]);
}

function columnOptions(state: EditorState, table: NamedTable | undefined): Completion[] {
  return (table ? columnsOf(state, table) : []).map(({ name, written }) => ({
    label: name,
    apply: written,
    detail: "column",
  }));
}

/** Tables at the start of a relationship's side, and columns or a schema's tables after a dot. */
function sideOffer(
  state: EditorState,
  before: string,
  tables: readonly NamedTable[],
): Offer | null {
  const list = columnListAtCursor.exec(before);
  if (list) {
    const typed = list[2]!;
    const table = tableOf(tables, pathNames(list[1]!));
    return { from: before.length - typed.length, typed, options: columnOptions(state, table) };
  }
  const [found, prefix, typed] = pathAtCursor.exec(before)!;
  if (!sideStart.test(before.slice(0, before.length - found.length))) {
    return null;
  }
  const from = before.length - typed!.length;
  if (prefix === "") {
    return { from, typed: typed!, options: tableOptions(tables) };
  }
  const path = pathNames(prefix!);
  const inSchema = tables.filter(
    ({ path: tablePath }) =>
      path.length === 1 && tablePath.length === 2 && tablePath[0]!.name === path[0],
  );
  const options = [
    ...columnOptions(state, tableOf(tables, path)),
    ...tableOptions(
      inSchema.map((table) => ({ ...table, path: table.path.slice(1), alias: null })),
    ),
  ];
  return { from, typed: typed!, options };
}

function settingsOwner(
  state: EditorState,
  settingsFrom: number,
  block: string | null,
): SettingsOwner {
  const line = state.doc.lineAt(settingsFrom);
  const keyword = /^\s*(\p{L}+)\b/u.exec(line.text.slice(0, settingsFrom - line.from))?.[1];
  const byKeyword = ownerByKeyword[keyword?.toLowerCase() ?? ""];
  if (byKeyword && block === null) {
    return byKeyword;
  }
  return ownerInBody[block ?? ""] ?? "Column";
}

function settingsOffer(
  state: EditorState,
  position: number,
  settingsFrom: number,
  block: string | null,
  tables: () => readonly NamedTable[],
): Offer | null {
  const inside = state.sliceDoc(settingsFrom + 1, position);
  const partFrom = withoutTexts(inside).lastIndexOf(",") + 1;
  const part = inside.slice(partFrom);
  const lineFrom = state.doc.lineAt(position).from;
  const atPart = settingsFrom + 1 + partFrom - lineFrom;
  const relationship = /^\s*ref\s*:/i.exec(part);
  if (relationship) {
    const offer = sideOffer(state, part.slice(relationship[0].length), tables());
    // A side stands behind the relationship's sign.
    return offer && /[<>-]/.test(withoutTexts(part))
      ? { ...offer, from: offer.from + atPart + relationship[0].length }
      : null;
  }
  const owner = settingsOwner(state, settingsFrom, block);
  const named = /^\s*([^:]*?)\s*:\s*([\p{L} ]*)$/u.exec(part);
  if (named) {
    const values = settingValues[named[1]!.toLowerCase()] ?? [];
    const typed = named[2]!;
    return {
      from: atPart + part.length - typed.length,
      typed,
      options: values.map((label) => ({ label })),
    };
  }
  const typed = /^\s*([\p{L} ]*)$/u.exec(part)?.[1];
  if (typed === undefined) {
    return null;
  }
  return { from: atPart + part.length - typed.length, typed, options: settingsByOwner[owner] };
}

function typeOptions(
  types: readonly OfferedType[],
  enums: readonly WrittenName[][],
  hasTyped: boolean,
): Completion[] {
  return [
    ...enums.map((path) => ({ label: shownPath(path), apply: writtenPath(path), detail: "enum" })),
    ...types
      .filter(({ isListed }) => isListed || hasTyped)
      .map(({ name, description }) => ({
        label: name,
        // A type of several words is one name only in quotes.
        apply: /^\w+$/.test(name) ? name : `"${name}"`,
        detail: description,
      })),
  ];
}

/** The options that fit what is typed, those that start with it first; none once it is complete. */
function fitting(options: readonly Completion[], typed: string, isExplicit: boolean): Completion[] {
  const wanted = unquoted(typed).toLowerCase().trimStart();
  const labelled = options.map((option) => ({ option, label: option.label.toLowerCase() }));
  if (!isExplicit && labelled.some(({ label }) => label === wanted)) {
    // Enter makes a new line again.
    return [];
  }
  const starting = labelled.filter(({ label }) => label.startsWith(wanted));
  const containing = labelled.filter(
    ({ label }) => !label.startsWith(wanted) && label.includes(wanted),
  );
  return [...starting, ...containing].map(({ option }) => option);
}

/** Offers what fits at the cursor. `loadTypes` gives the types of the diagram's dialect. */
export function dbmlCompletionSource(
  loadTypes: () => Promise<readonly OfferedType[]>,
): CompletionSource {
  return async (context: CompletionContext) => {
    const { state, pos: position, explicit: isExplicit } = context;
    const treeTo = (end: number) =>
      ensureSyntaxTree(state, end, readingMilliseconds) ?? syntaxTree(state);
    const tree = treeTo(position);
    // Read only where they are offered: in a long text that takes a while.
    const names = () => dbmlNames(state, treeTo(state.doc.length));
    const node = tree.resolveInner(position, -1);
    // At its end a string is over, a line comment is not.
    if (textNodes.has(node.name) && (position < node.to || node.name === "LineComment")) {
      return null;
    }
    const line = state.doc.lineAt(position);
    const before = line.text.slice(0, position - line.from);
    const block = blockAround(state, position);
    const typedWord = /^\s*(\p{L}*)$/u.exec(before)?.[1];

    let offer: Offer | null = null;
    const settingsFrom = openSettings(state, position, tree);
    const relationship = relationshipStart.exec(before);
    if (settingsFrom !== null) {
      offer = settingsOffer(state, position, settingsFrom, block, () => names().tables);
    } else if (relationship) {
      const side = sideOffer(state, before.slice(relationship[0].length), names().tables);
      offer = side && { ...side, from: side.from + relationship[0].length };
    } else if (block === "ref") {
      offer = sideOffer(state, before, names().tables);
    } else if (block === "tablegroup") {
      const found = /^\s*(\S*)$/u.exec(before);
      offer = found && {
        from: before.length - found[1]!.length,
        typed: found[1]!,
        options: tableOptions(names().tables),
      };
    } else if (block === "table" || block === "tablepartial") {
      const type = typeAtCursor.exec(before)?.[1];
      if (type !== undefined) {
        const options = typeOptions(await loadTypes(), names().enums, type !== "");
        offer = { from: before.length - type.length, typed: type, options };
      } else if (typedWord !== undefined && isExplicit) {
        // While a column's name is typed nothing may take the Enter.
        const from = before.length - typedWord.length;
        offer = { from, typed: typedWord, options: tableKeywords };
      }
    } else if (block === null && typedWord !== undefined && (typedWord !== "" || isExplicit)) {
      offer = { from: before.length - typedWord.length, typed: typedWord, options: topKeywords };
    }
    const options = offer ? fitting(offer.options, offer.typed, isExplicit) : [];
    return offer && options.length > 0
      ? { from: line.from + offer.from, options, filter: false }
      : null;
  };
}
