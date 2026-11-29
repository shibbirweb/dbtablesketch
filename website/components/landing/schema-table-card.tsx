import { KeyRoundIcon, LinkIcon, Table2Icon } from "lucide-react";
import type { CSSProperties } from "react";

import { cn } from "@/lib/utils";

export type SchemaColumn = {
  name: string;
  type: string;
  /** A primary key gets an amber key, a foreign key a blue link. */
  key?: "primary" | "foreign";
};

type SchemaTableCardProps = {
  tableName: string;
  columns: SchemaColumn[];
  /** Drawn as the table being edited: a blue outline with resize handles. */
  isSelected?: boolean;
  className?: string;
  /** Where the card sits on a diagram board. */
  style?: CSSProperties;
};

/** Row height in the hero diagram's coordinates; the relationship lines are drawn to match. */
export const schemaRowHeight = 28;
export const schemaHeaderHeight = 36;

/** A database table as the editor draws it: a header with the name, then one row per column. */
export function SchemaTableCard({
  tableName,
  columns,
  isSelected = false,
  className,
  style,
}: SchemaTableCardProps) {
  return (
    <div
      style={style}
      className={cn(
        "relative overflow-visible rounded-lg border bg-fd-card font-mono text-[12px] shadow-sm",
        isSelected && "border-blueprint ring-2 ring-blueprint/30",
        className,
      )}
    >
      <div
        className="flex items-center gap-2 rounded-t-lg border-b bg-blueprint-soft px-3"
        style={{ height: schemaHeaderHeight }}
      >
        <Table2Icon aria-hidden="true" className="size-3.5 text-blueprint" />
        <span className="font-semibold text-fd-foreground">{tableName}</span>
      </div>
      <ul>
        {columns.map((column, index) => (
          <li
            key={column.name}
            className={cn(
              "flex items-center gap-2 px-3",
              index % 2 === 1 && "bg-row-alternate",
              index === columns.length - 1 && "rounded-b-lg",
            )}
            style={{ height: schemaRowHeight }}
          >
            <span className="flex w-3.5 justify-center">
              {column.key === "primary" && (
                <KeyRoundIcon aria-label="primary key" className="size-3 text-key" />
              )}
              {column.key === "foreign" && (
                <LinkIcon aria-label="foreign key" className="size-3 text-blueprint" />
              )}
            </span>
            <span className="text-fd-foreground">{column.name}</span>
            <span className="ml-auto text-fd-muted-foreground">{column.type}</span>
          </li>
        ))}
      </ul>
      {isSelected && (
        <>
          {["-left-1 -top-1", "-right-1 -top-1", "-left-1 -bottom-1", "-right-1 -bottom-1"].map(
            (corner) => (
              <span
                key={corner}
                aria-hidden="true"
                className={cn(
                  "absolute size-2 rounded-[2px] border border-blueprint bg-fd-card",
                  corner,
                )}
              />
            ),
          )}
        </>
      )}
    </div>
  );
}
