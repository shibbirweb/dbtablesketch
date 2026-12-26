// What the shared table card draws (11-ui-architecture.md, Design preview parity): plain values,
// so the design preview passes its sample tables and the real canvas the core's render data, and
// both draw the same card.

export type KeyIcon = "primary" | "foreign" | "unique" | "index" | null;

export type TableCardColumn = {
  id: string;
  name: string;
  /** The type as the row shows it (`varchar(255)`, MySQL `enum('a','b')`, `int unsigned`). */
  typeText: string;
  isNullable: boolean;
  keyIcon: KeyIcon;
  /** The comment's text; empty when there is none. */
  comment: string;
  /** Whether the column has a comment, also when its text is not sent at this level. */
  hasComment: boolean;
  /** An enum's values: the type is then cut at half the row, the values in its tooltip. */
  enumValues?: string[];
  /** The enum's type name for its tooltip (`order_status`, `enum`). */
  enumTypeName?: string;
  /** The AI badge (CO-04.3). */
  isAutoIncrement?: boolean;
  /** A SQL Server identity column's seed and increment, for the badge's tooltip (CO-07.3). */
  identity?: { seed: number; increment: number };
  /** The `=` badge with the default in its tooltip (CO-04.3). */
  defaultValue?: string;
  /** The CK badge with the expressions of the column's checks in its tooltip (CO-20.3). */
  checks?: readonly string[];
};

export type TableCardTable = {
  id: string;
  name: string;
  /** The schema shown before the name (DB-09.3); none in the default schema. */
  schemaName?: string | null;
  /** A CSS color for the header stripe and tint (`var(--table-blue)`, `#3b82f6`). */
  color: string;
  comment: string;
  hasComment: boolean;
  width: number;
  /** All the table's columns, for the collapsed header's count. */
  columnCount: number;
  isCollapsed: boolean;
  isLocked: boolean;
};

/**
 * How much of a table's color its header mixes into the card, in percent (TH-01.2). A palette
 * color comes as its theme token (`var(--table-blue)`), tuned for both themes: 12%. A color from
 * elsewhere (an imported file) is drawn as it is: 8%, so a near white or near black one still
 * leaves the header's text and issue badge at 4.5:1 in either theme.
 */
export function tableHeaderTintPercent(color: string): number {
  return color.startsWith("var(") ? 12 : 8;
}
