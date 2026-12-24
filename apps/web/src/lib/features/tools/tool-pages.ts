// The tools pages: those that make a diagram from a text (IM-12) and the SQL formatter (TL-01).
import type { Dialect, InputFormat } from "@dbtablesketch/core-protocol";

export const textToDiagramPages = [
  { name: "sql-to-diagram", format: "sql" },
  { name: "dbml-to-diagram", format: "dbml" },
] as const satisfies readonly { name: string; format: InputFormat }[];

export type TextToDiagramPageName = (typeof textToDiagramPages)[number]["name"];

export type ToolPageName = TextToDiagramPageName | "sql-formatter";

/** Every tools page, in the order /tools lists them (IM-12.4). */
export const toolPageNames: readonly ToolPageName[] = [
  ...textToDiagramPages.map(({ name }) => name),
  "sql-formatter",
];

/** The dialects a tools page offers, after Auto-detect where it has that (IM-12.1, TL-01.1). */
export const toolDialects = [
  "mysql",
  "mariadb",
  "postgresql",
  "sqlserver",
  "sqlite",
] as const satisfies readonly Dialect[];

/** The text on a tools page; the dialect is null while it is detected. */
export type ToolText = { text: string; dialect: Dialect | null };

export function formatOfPage(pageName: TextToDiagramPageName): "sql" | "dbml" {
  return pageName === "sql-to-diagram" ? "sql" : "dbml";
}
