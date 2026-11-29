import { MousePointer2Icon } from "lucide-react";

import { cn } from "@/lib/utils";

import { schemaHeaderHeight, schemaRowHeight, SchemaTableCard } from "./schema-table-card";

/**
 * The diagram is laid out on a 560 by 420 board and scaled to fit: 0.5 on phones, 0.65 from 400px,
 * 0.85 from 640px and full size from 1024px. The outer box takes the scaled size.
 */
const boardWidth = 560;
const boardHeight = 420;

const usersTable = { left: 16, top: 24, width: 200 };
const diagramsTable = { left: 334, top: 44, width: 210 };
const tablesTable = { left: 170, top: 252, width: 216 };

/** The vertical middle of a column's row on the board. */
function rowMiddle(tableTop: number, rowIndex: number): number {
  return tableTop + schemaHeaderHeight + rowIndex * schemaRowHeight + schemaRowHeight / 2;
}

/** Crow's foot ("many") where a line enters a table at (x, y) from the given side. */
function crowsFootPath(x: number, y: number, fromSide: "left" | "right"): string {
  const direction = fromSide === "right" ? 1 : -1;
  const spread = 10 * direction;
  return `M${x + spread} ${y} L${x} ${y - 6} M${x + spread} ${y} L${x} ${y + 6} M${x + spread} ${y} L${x} ${y}`;
}

/** A single bar ("one") across a line at (x, y). */
function oneMarkPath(x: number, y: number, isVertical = false): string {
  return isVertical ? `M${x - 6} ${y} L${x + 6} ${y}` : `M${x} ${y - 6} L${x} ${y + 6}`;
}

/**
 * A small schema as the editor will draw it: three tables on the canvas grid, joined by
 * relationship lines with crow's feet, one table selected. Decorative; the text beside it says
 * what the app does.
 */
export function ErDiagramIllustration({ className }: { className?: string }) {
  const usersIdY = rowMiddle(usersTable.top, 0);
  const ownerIdY = rowMiddle(diagramsTable.top, 1);
  const usersRight = usersTable.left + usersTable.width;
  const diagramsBottomX = diagramsTable.left + diagramsTable.width / 2;
  const diagramsBottomY = diagramsTable.top + schemaHeaderHeight + 4 * schemaRowHeight;
  const diagramIdY = rowMiddle(tablesTable.top, 1);
  const tablesRight = tablesTable.left + tablesTable.width;

  return (
    <div
      aria-hidden="true"
      className={cn(
        "relative mx-auto h-[210px] w-[280px] min-[400px]:h-[273px] min-[400px]:w-[364px] sm:h-[357px] sm:w-[476px] lg:h-[420px] lg:w-[560px]",
        className,
      )}
    >
      <div
        className="blueprint-grid absolute top-0 left-0 origin-top-left scale-[0.5] rounded-xl border bg-fd-background/60 min-[400px]:scale-[0.65] sm:scale-[0.85] lg:scale-100"
        style={{ width: boardWidth, height: boardHeight }}
      >
        <svg
          className="absolute inset-0 text-blueprint"
          width={boardWidth}
          height={boardHeight}
          viewBox={`0 0 ${boardWidth} ${boardHeight}`}
          fill="none"
        >
          <path
            className="relationship-line"
            d={`M${usersRight} ${usersIdY} C${usersRight + 60} ${usersIdY}, ${diagramsTable.left - 60} ${ownerIdY}, ${diagramsTable.left} ${ownerIdY}`}
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <path d={oneMarkPath(usersRight + 8, usersIdY)} stroke="currentColor" strokeWidth="1.5" />
          <path
            d={crowsFootPath(diagramsTable.left, ownerIdY, "left")}
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <path
            className="relationship-line"
            d={`M${diagramsBottomX} ${diagramsBottomY} C${diagramsBottomX} ${diagramIdY - 40}, ${tablesRight + 70} ${diagramIdY}, ${tablesRight} ${diagramIdY}`}
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <path
            d={oneMarkPath(diagramsBottomX, diagramsBottomY + 8, true)}
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <path
            d={crowsFootPath(tablesRight, diagramIdY, "right")}
            stroke="currentColor"
            strokeWidth="1.5"
          />
        </svg>

        <SchemaTableCard
          tableName="users"
          className="absolute"
          style={usersTable}
          columns={[
            { name: "id", type: "uuid", key: "primary" },
            { name: "email", type: "varchar" },
            { name: "name", type: "varchar" },
            { name: "created_at", type: "timestamp" },
          ]}
        />
        <SchemaTableCard
          tableName="diagrams"
          className="absolute"
          style={diagramsTable}
          columns={[
            { name: "id", type: "uuid", key: "primary" },
            { name: "owner_id", type: "uuid", key: "foreign" },
            { name: "title", type: "varchar" },
            { name: "updated_at", type: "timestamp" },
          ]}
        />
        <SchemaTableCard
          tableName="tables"
          isSelected
          className="absolute"
          style={tablesTable}
          columns={[
            { name: "id", type: "uuid", key: "primary" },
            { name: "diagram_id", type: "uuid", key: "foreign" },
            { name: "name", type: "varchar" },
            { name: "position", type: "point" },
          ]}
        />
        <MousePointer2Icon
          className="absolute size-5 fill-fd-foreground text-fd-background"
          style={{ left: tablesRight - 30, top: tablesTable.top + 22 }}
        />
      </div>
    </div>
  );
}
