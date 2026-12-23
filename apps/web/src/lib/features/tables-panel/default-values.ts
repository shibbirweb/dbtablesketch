// A column's default value with its kind inferred as it is typed (CO-05, 06-data-model.md,
// Default): a function the dialect knows is an expression (exported unquoted), a number on a
// numeric column is a number, as 1 and 0 are on SQL Server's `bit`, `true` and `false` on a boolean column are booleans, `null` is
// null, and anything in single quotes, or any other text, is a string (exported quoted).
import type { CatalogType, Default, Dialect, TypeCatalog } from "@dbtablesketch/core-protocol";

const numericFamilies = new Set<CatalogType["family"]>(["integer", "decimal", "float"]);
/** Dialects whose boolean type holds the numbers 1 and 0, which is how their scripts write it. */
const dialectsWithNumbersAsBooleans: readonly Dialect[] = ["sqlserver"];
const numberPattern = /^[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?$/;
const functionPattern = /^([a-z_][a-z0-9_]*)\s*(\(.*\))?$/is;

/** Whether the text calls a function the dialect knows (`now()`, `CURRENT_TIMESTAMP`). */
function isKnownFunction(text: string, catalog: TypeCatalog | null): boolean {
  const match = functionPattern.exec(text);
  return match !== null && (catalog?.functions.includes(match[1]!.toLowerCase()) ?? false);
}

/** The default the typed text means; empty text means no default. */
export function inferDefault(
  text: string,
  family: CatalogType["family"] | undefined,
  catalog: TypeCatalog | null,
): Default | null {
  const trimmed = text.trim();
  if (trimmed === "") {
    return null;
  }
  if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return { kind: "string", value: trimmed.slice(1, -1).replaceAll("''", "'") };
  }
  if (trimmed.toLowerCase() === "null") {
    return { kind: "null" };
  }
  if (isKnownFunction(trimmed, catalog)) {
    return { kind: "expression", value: trimmed };
  }
  if (family && numericFamilies.has(family) && numberPattern.test(trimmed)) {
    return { kind: "number", value: Number(trimmed) };
  }
  const takesOneAndZero =
    family === "boolean" &&
    catalog !== null &&
    dialectsWithNumbersAsBooleans.includes(catalog.dialect);
  if (takesOneAndZero && /^[01]$/.test(trimmed)) {
    return { kind: "number", value: Number(trimmed) };
  }
  if (family === "boolean" && /^(true|false)$/i.test(trimmed)) {
    return { kind: "boolean", value: trimmed.toLowerCase() === "true" };
  }
  return { kind: "string", value: trimmed };
}

/**
 * The text that shows a default in its field. A string that would read as another kind is shown
 * in quotes, so saving the field again keeps it a string (`'now()'`, CO-05.3).
 */
export function defaultText(
  value: Default | null,
  family: CatalogType["family"] | undefined,
  catalog: TypeCatalog | null,
): string {
  if (value === null) {
    return "";
  }
  switch (value.kind) {
    case "null":
      return "NULL";
    case "number":
      return String(value.value);
    case "boolean":
      return String(value.value);
    case "expression":
      return value.value;
    case "string": {
      const readsAsString = inferDefault(value.value, family, catalog)?.kind === "string";
      const hasQuotes = value.value.startsWith("'") && value.value.endsWith("'");
      return readsAsString && !hasQuotes && value.value.trim() === value.value
        ? value.value
        : `'${value.value.replaceAll("'", "''")}'`;
    }
  }
}
