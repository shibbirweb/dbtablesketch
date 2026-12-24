// The names a DBML text gives its tables, columns and enums, read from the editor's syntax tree for
// autocomplete (CM-06.2). The text and not the diagram is asked, so a table typed a moment ago is
// offered too, also while something else in the text has a mistake. Part of the code editor's own
// chunk (CM-01.4).
import type { EditorState } from "@codemirror/state";
import type { SyntaxNode, Tree } from "@lezer/common";

/** A name as the text means it, and as it is written there, with its quotes. */
export type WrittenName = { name: string; written: string };

export type NamedTable = {
  /** The schema and the table's name, or the name alone. */
  path: WrittenName[];
  alias: WrittenName | null;
  block: SyntaxNode;
};

export type DbmlNames = { tables: NamedTable[]; enums: WrittenName[][] };

const namesByTree = new WeakMap<Tree, DbmlNames>();

/** The name without its quotes and escapes. */
export function unquoted(written: string): string {
  return written.startsWith('"')
    ? written
        .slice(1, written.length > 1 && written.endsWith('"') ? -1 : undefined)
        .replace(/\\(.)/gs, "$1")
    : written;
}

function namesIn(state: EditorState, node: SyntaxNode): WrittenName[] {
  const names: WrittenName[] = [];
  for (let child = node.firstChild; child; child = child.nextSibling) {
    if (child.name === "Identifier" || child.name === "QuotedIdentifier") {
      const written = state.sliceDoc(child.from, child.to);
      names.push({ name: unquoted(written), written });
    }
  }
  return names;
}

/** Every table and enum of the text `tree` was read from. */
export function dbmlNames(state: EditorState, tree: Tree): DbmlNames {
  const known = namesByTree.get(tree);
  if (known) {
    return known;
  }
  const names: DbmlNames = { tables: [], enums: [] };
  for (let block = tree.topNode.firstChild; block; block = block.nextSibling) {
    if (block.name !== "Table" && block.name !== "Enum") {
      continue;
    }
    const blockName = block.getChild("BlockName");
    const path = blockName ? namesIn(state, blockName).slice(-2) : [];
    if (path.length === 0) {
      continue;
    }
    if (block.name === "Enum") {
      names.enums.push(path);
    } else {
      const alias = block.getChild("Alias");
      names.tables.push({ path, alias: (alias && namesIn(state, alias)[0]) ?? null, block });
    }
  }
  namesByTree.set(tree, names);
  return names;
}

/** The columns of a table, in its order. */
export function columnsOf(state: EditorState, table: NamedTable): WrittenName[] {
  const columns = table.block.getChild("TableBody")?.getChildren("Column") ?? [];
  return columns.flatMap((column) => {
    const columnName = column.getChild("ColumnName");
    return columnName ? namesIn(state, columnName) : [];
  });
}
