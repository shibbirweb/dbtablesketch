// The text the attributes toggle's tooltip lists (CO-04.2), shared by the editor and the design
// preview: "default now(), auto increment, unsigned, check price > 0",
// empty when the column has none.

export type ColumnAttributeValues = {
  /** The default as its field shows it; empty for none. */
  defaultValue: string;
  isAutoIncrement: boolean;
  /** Only counted where the dialect has unsigned columns (MySQL). */
  isUnsigned: boolean;
  /** The expressions of the column's checks (CO-20.1). */
  checks: readonly string[];
};

export function columnAttributeSummary(attributes: ColumnAttributeValues): string {
  return [
    attributes.defaultValue ? `default ${attributes.defaultValue}` : "",
    attributes.isAutoIncrement ? "auto increment" : "",
    attributes.isUnsigned ? "unsigned" : "",
    ...attributes.checks.map((expression) => `check ${expression}`),
  ]
    .filter((part) => part !== "")
    .join(", ");
}
