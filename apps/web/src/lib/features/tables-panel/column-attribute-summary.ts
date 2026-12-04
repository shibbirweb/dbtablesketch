// The text the attributes toggle's tooltip lists (CO-04.2), shared by the editor and the design
// preview: "default now(), auto increment, unsigned", empty when the column has none.

export type ColumnAttributeValues = {
  /** The default as its field shows it; empty for none. */
  defaultValue: string;
  isAutoIncrement: boolean;
  /** Only counted where the dialect has unsigned columns (MySQL). */
  isUnsigned: boolean;
};

export function columnAttributeSummary(attributes: ColumnAttributeValues): string {
  return [
    attributes.defaultValue ? `default ${attributes.defaultValue}` : "",
    attributes.isAutoIncrement ? "auto increment" : "",
    attributes.isUnsigned ? "unsigned" : "",
  ]
    .filter((part) => part !== "")
    .join(", ");
}
