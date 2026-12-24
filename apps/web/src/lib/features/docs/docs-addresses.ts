// The addresses inside a diagram's docs (DC-02.1, DC-04; D26 and D27 of the Phase 2 criteria), written
// and read here and nowhere else: `<docs>/<table>`, `<docs>/<schema>/<table>` and `#column-<column>`
// after either, by name and percent-encoded. `<docs>` is the overview's resolved address, which
// differs between a diagram's own docs, the shared ones and an embed.
import type { DocsTableName } from "./docs-description.ts";

const columnHashStart = "#column-";

/**
 * A browser takes `.` and `..` for steps in the path, percent-encoded too, so a table with such a
 * name is encoded twice.
 */
function encodeName(name: string): string {
  return name === "." || name === ".." ? name.replaceAll(".", "%252E") : encodeURIComponent(name);
}

function decodeName(encodedName: string): string {
  let name: string;
  try {
    name = decodeURIComponent(encodedName);
  } catch {
    // Badly encoded by hand: taken as written, which names no table.
    return encodedName;
  }
  return name === "%2E" || name === "%2E%2E" ? name.replaceAll("%2E", ".") : name;
}

/** A table's page. */
export function docsTableAddress(docsAddress: string, table: DocsTableName): string {
  const names = table.schemaName === null ? [table.name] : [table.schemaName, table.name];
  return [docsAddress, ...names.map(encodeName)].join("/");
}

/** A column's row on its table's page. */
export function docsColumnAddress(
  docsAddress: string,
  table: DocsTableName,
  columnName: string,
): string {
  return `${docsTableAddress(docsAddress, table)}${columnHashStart}${encodeURIComponent(columnName)}`;
}

/**
 * The table a page's path names, or null on the overview. `path` is the address's path as the
 * browser has it, still encoded, so a slash in a name is not taken for one between names.
 */
export function readDocsTableName(docsAddress: string, path: string): DocsTableName | null {
  const encodedNames = path
    .slice(docsAddress.length)
    .split("/")
    .filter((encodedName) => encodedName !== "");
  const [first, ...others] = encodedNames.map(decodeName);
  if (first === undefined) {
    return null;
  }
  return others.length === 0
    ? { schemaName: null, name: first }
    : { schemaName: first, name: others.join("/") };
}

/** The column an address's hash names, or null when it names none. */
export function readDocsColumnName(hash: string): string | null {
  return hash.startsWith(columnHashStart) ? decodeName(hash.slice(columnHashStart.length)) : null;
}
