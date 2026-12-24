// Table actions for the editor (TB-01 to TB-12, CV-12): each one is a `session.apply` with core
// operations, so it is one undo step and the UI never edits the document (D14). The canvas, the
// Tables list, the inspector, the menu bar and the shortcuts all call these. A refused change
// shows a toast and leaves the diagram as it was (11-ui-architecture.md, Errors).
import type { Id, Operation } from "@dbtablesketch/core-protocol";
import { getContext, setContext } from "svelte";

import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { newObjectId } from "#lib/core";
import { messages } from "#lib/i18n/en.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { DiagramIndex } from "#lib/state/diagram-index.svelte.ts";
import type { LayoutState } from "#lib/state/layout-state.svelte.ts";
import type { SelectionState } from "#lib/state/selection-state.svelte.ts";

import {
  alignedPositions,
  distributedPositions,
  type Alignment,
  type DistributeAxis,
  type TablePosition,
} from "#lib/features/canvas-ui/arrange-tables.ts";
import { newKeyTypeFields } from "#lib/features/tables-panel/column-templates.ts";

import { applyEdit, isSchemaEditable } from "./apply-edit.ts";
import type { SchemaPause } from "./schema-pause.ts";

/** Arrow-key presses on the same tables closer together than this are one undo step (SE-11.1). */
export const nudgeBurstMilliseconds = 800;

const labels = messages.tableEditing.labels;
const contextKey = Symbol("table-actions");
/** How far a duplicate or each further paste lands from its source (SE-03.1, SE-03.4). */
export const pasteOffset = 24;

type Dependencies = {
  session: CoreSession;
  index: DiagramIndex;
  selection: SelectionState;
  layout: LayoutState;
  /** Whether the diagram can be edited here now (not read-only, not edited in another tab). */
  isEditable: () => boolean;
  /** Why the schema cannot change now though the diagram can (CM-04.7). */
  schemaPause?: SchemaPause;
};

export class TableActions {
  /** A table whose name field in the Tables list should take focus with its text selected. */
  tableNameToFocus = $state<Id | null>(null);
  readonly #dependencies: Dependencies;

  constructor(dependencies: Dependencies) {
    this.#dependencies = dependencies;
  }

  /** Whether the schema can be changed here now. */
  get isEditable(): boolean {
    return isSchemaEditable(this.#dependencies);
  }

  /** Whether places, sizes and line shapes can be changed, also while the schema waits. */
  get canArrange(): boolean {
    return this.#dependencies.isEditable();
  }

  /**
   * Adds a table at a diagram point (TB-01.1): a unique `table_N` name and an `id` primary key of
   * the diagram's default column type, `int unsigned` on MySQL and MariaDB until another default
   * is chosen in Diagram settings (TB-02.1, DM-05.4). It is selected, opened in the Tables list
   * (TB-01.2) and its name field takes focus with the name selected (TB-02.2).
   */
  async addTableAt(position: { x: number; y: number }): Promise<Id | null> {
    const { session, index, selection, layout } = this.#dependencies;
    const tableId = newObjectId();
    const tableName = index.nextTableName();
    const isAdded = await this.#apply(labels.add(tableName), [
      {
        op: "table.add",
        table: {
          id: tableId,
          name: tableName,
          columns: [
            {
              id: newObjectId(),
              name: "id",
              primary_key: true,
              ...newKeyTypeFields(session.dialect, session.defaultColumnType),
            },
          ],
        },
        position: { x: Math.round(position.x), y: Math.round(position.y) },
      },
    ]);
    if (!isAdded) {
      return null;
    }
    selection.select(tableId);
    selection.lastEditedTableId = tableId;
    layout.showLeftPanelTab("tables");
    this.tableNameToFocus = tableId;
    this.#dependencies.session.announcer.say(messages.tableEditing.added(tableName));
    return tableId;
  }

  /**
   * Renames a table (TB-03). A name another table has is refused with a message and the old
   * name stays (TB-03.2); an empty name becomes a generated unique one (TB-12.1). Returns
   * whether the name changed.
   */
  async renameTable(tableId: Id, tableName: string): Promise<boolean> {
    const { index } = this.#dependencies;
    const current = index.get(tableId);
    let wanted = tableName.trim();
    if (wanted === "") {
      wanted = index.nextTableName();
    }
    if (current?.name === wanted) {
      return false;
    }
    if (index.hasTableNamed(wanted, tableId)) {
      toast.error(messages.tableEditing.nameTaken(wanted));
      return false;
    }
    return this.#apply(
      labels.rename(current?.name ?? "", wanted),
      [{ op: "table.update", id: tableId, set: { name: wanted } }],
      tableId,
    );
  }

  async setTableColor(tableId: Id, color: string | null): Promise<void> {
    await this.#apply(
      labels.color(this.#nameOf(tableId)),
      [{ op: "table.update", id: tableId, set: { color } }],
      tableId,
    );
  }

  async setTableComment(tableId: Id, comment: string): Promise<void> {
    await this.#apply(
      labels.comment(this.#nameOf(tableId)),
      [{ op: "table.update", id: tableId, set: { comment } }],
      tableId,
    );
  }

  /**
   * Duplicates a table beside the original with every column, index, check and attribute, a
   * unique name and new ids; relationships are not copied (TB-06). The copy lands 24 units right
   * of and below it, as the design preview's Duplicate (SE-03.4), and is selected.
   */
  async duplicateTable(tableId: Id): Promise<Id | null> {
    const { session, selection, index } = this.#dependencies;
    const detail = await session.objectDetail(tableId).catch(() => null);
    if (detail?.kind !== "table") {
      return null;
    }
    const table = detail.table;
    const idMap: Record<Id, Id> = {};
    for (const object of [
      ...table.columns,
      ...table.columns.flatMap((column) => column.checks),
      ...table.indexes,
      ...table.checks,
    ]) {
      idMap[object.id] = newObjectId();
    }
    const copyId = newObjectId();
    const entry = index.get(tableId);
    const isDuplicated = await this.#apply(messages.clipboard.duplicated(1), [
      {
        op: "table.duplicate",
        id: tableId,
        new_id: copyId,
        id_map: idMap,
        ...(entry ? { position: { x: entry.x + pasteOffset, y: entry.y + pasteOffset } } : {}),
      },
    ]);
    if (!isDuplicated) {
      return null;
    }
    selection.select(copyId);
    selection.lastEditedTableId = copyId;
    return copyId;
  }

  /**
   * Deletes tables with their columns, indexes, checks, sample data and relationships, as one
   * undo step (TB-07.1).
   */
  async deleteTables(tableIds: readonly Id[]): Promise<void> {
    const { index, selection } = this.#dependencies;
    const tables = tableIds.filter((tableId) => index.get(tableId)?.kind === "table");
    if (tables.length === 0) {
      return;
    }
    const names = tables.map((tableId) => index.get(tableId)?.name ?? "");
    const isDeleted = await this.#apply(
      labels.delete(names),
      tables.map((tableId): Operation => ({ op: "table.delete", id: tableId })),
    );
    if (isDeleted) {
      selection.forget(tables);
      this.#dependencies.session.announcer.say(messages.tableEditing.deleted(names.join(", ")));
    }
  }

  /**
   * Moves tables to absolute positions as one undo step (a drag that ended, SE-01.4). A label
   * names what happened ("3 tables aligned"); by default "Table users moved".
   */
  async moveTables(
    moves: readonly TablePosition[],
    label?: string,
    mergeKey: string | null = null,
  ): Promise<boolean> {
    // A locked table stays where it is (TB-14.1): drags, arrow keys and Arrange leave it.
    const movable = moves.filter((move) => !this.#dependencies.index.get(move.id)?.locked);
    if (movable.length === 0) {
      return true;
    }
    const rounded = movable.map((move) => ({
      id: move.id,
      x: Math.round(move.x),
      y: Math.round(move.y),
    }));
    return applyEdit(
      this.#dependencies,
      label ?? labels.move(movable.map((move) => this.#nameOf(move.id))),
      [{ op: "layout.move", moves: rounded }],
      // A note moved is not a table edited (CO-01.2).
      this.#dependencies.index.get(movable[0]!.id)?.kind === "table" ? movable[0]!.id : undefined,
      mergeKey,
    );
  }

  #lastNudge: { tableKey: string; time: number; mergeKey: string } | null = null;
  /** Where the nudges still on their way put each table, so the next press starts there. */
  // Bookkeeping, never rendered.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  readonly #nudgeTargets = new Map<Id, { x: number; y: number }>();
  /** Nudges run one after another, so quick presses never overtake each other. */
  #nudgeQueue: Promise<unknown> = Promise.resolve();

  /**
   * Arrow keys (SE-11.1): moves the tables by a step. Presses on the same tables less than
   * 0.8 s apart share a merge key, so the core keeps them as one undo step. A press while the
   * last one is still on its way starts from where that one puts the tables.
   */
  async nudgeTables(tableIds: readonly Id[], deltaX: number, deltaY: number): Promise<boolean> {
    const { index } = this.#dependencies;
    // A note is nudged the same way (SE-11.1, the design preview's); a locked table stays
    // (TB-14.1).
    const entries = tableIds.flatMap((tableId) => {
      const entry = index.get(tableId);
      return (entry?.kind === "table" && !entry.locked) || entry?.kind === "note" ? [entry] : [];
    });
    if (entries.length === 0) {
      return false;
    }
    const tableKey = entries.map((entry) => entry.id).join(",");
    const now = Date.now();
    const last = this.#lastNudge;
    const mergeKey =
      last && last.tableKey === tableKey && now - last.time < nudgeBurstMilliseconds
        ? last.mergeKey
        : `nudge:${now}`;
    this.#lastNudge = { tableKey, time: now, mergeKey };
    const moves = entries.map((entry) => {
      const from = this.#nudgeTargets.get(entry.id) ?? entry;
      const target = { id: entry.id, x: from.x + deltaX, y: from.y + deltaY };
      this.#nudgeTargets.set(entry.id, { x: target.x, y: target.y });
      return target;
    });
    const label = entries.every((entry) => entry.kind === "note")
      ? messages.groupAndNoteLabels.noteMoved
      : undefined;
    const moving = this.#nudgeQueue.then(() => this.moveTables(moves, label, mergeKey));
    this.#nudgeQueue = moving;
    await moving;
    if (this.#nudgeQueue === moving) {
      this.#nudgeTargets.clear();
    }
    return true;
  }

  /** Aligns several tables' edges, centers or middles as one undo step (SE-10.1). */
  async alignTables(tableIds: readonly Id[], alignment: Alignment): Promise<void> {
    const boxes = this.#tableBoxes(tableIds);
    if (boxes.length < 2) {
      return;
    }
    await this.#moveChanged(
      alignedPositions(boxes, alignment),
      messages.arrange.alignedLabel(boxes.length),
    );
  }

  /** Equal gaps between three or more tables, across or down, as one undo step (SE-10.1). */
  async distributeTables(tableIds: readonly Id[], axis: DistributeAxis): Promise<void> {
    const boxes = this.#tableBoxes(tableIds);
    if (boxes.length < 3) {
      return;
    }
    await this.#moveChanged(
      distributedPositions(boxes, axis),
      messages.arrange.distributedLabel(boxes.length),
    );
  }

  #tableBoxes(tableIds: readonly Id[]) {
    const { index } = this.#dependencies;
    return tableIds.flatMap((tableId) => {
      const entry = index.get(tableId);
      return entry?.kind === "table" ? [entry] : [];
    });
  }

  /** Moves only the tables whose place changes, as the design preview does. */
  async #moveChanged(positions: TablePosition[], label: string): Promise<void> {
    const { index } = this.#dependencies;
    const moves = positions.filter((position) => {
      const entry = index.get(position.id);
      return entry && (entry.x !== position.x || entry.y !== position.y);
    });
    if (moves.length > 0) {
      await this.moveTables(moves, label);
    }
  }

  /** A resize that ended: the width, and the left edge when the left side moved (TB-11.1). */
  async resizeTable(tableId: Id, x: number, width: number): Promise<boolean> {
    const entry = this.#dependencies.index.get(tableId);
    const operations: Operation[] = [
      { op: "layout.resize", id: tableId, width: Math.round(width) },
    ];
    if (entry && Math.round(x) !== entry.x) {
      operations.unshift({
        op: "layout.move",
        moves: [{ id: tableId, x: Math.round(x), y: entry.y }],
      });
    }
    return this.#apply(labels.resize, operations, tableId);
  }

  #lastWidthStep: { tableId: Id; time: number; mergeKey: string } | null = null;
  /** The width the steps still on their way give each table, so the next press starts there. */
  // Bookkeeping, never rendered.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  readonly #widthTargets = new Map<Id, number>();
  /** Width steps run one after another, as nudges do. */
  #widthQueue: Promise<unknown> = Promise.resolve();

  /**
   * Alt+ArrowLeft and Alt+ArrowRight (TH-04.1, D8): a table one step narrower or wider, never
   * below `minimumWidth`; a locked table keeps its size, as in the design preview. Presses on the
   * same table less than 0.8 s apart share a merge key, so they are one undo step, as nudges are.
   */
  async stepTableWidth(tableId: Id, deltaWidth: number, minimumWidth: number): Promise<boolean> {
    const entry = this.#dependencies.index.get(tableId);
    if (entry?.kind !== "table" || entry.locked) {
      return false;
    }
    const from = this.#widthTargets.get(tableId) ?? entry.w;
    const width = Math.max(minimumWidth, Math.round(from + deltaWidth));
    if (width === from) {
      return false;
    }
    const now = Date.now();
    const last = this.#lastWidthStep;
    const mergeKey =
      last && last.tableId === tableId && now - last.time < nudgeBurstMilliseconds
        ? last.mergeKey
        : `width:${now}`;
    this.#lastWidthStep = { tableId, time: now, mergeKey };
    this.#widthTargets.set(tableId, width);
    const resizing = this.#widthQueue.then(() =>
      applyEdit(
        this.#dependencies,
        labels.resize,
        [{ op: "layout.resize", id: tableId, width }],
        tableId,
        mergeKey,
      ),
    );
    this.#widthQueue = resizing;
    const isResized = await resizing;
    if (this.#widthQueue === resizing) {
      this.#widthTargets.clear();
    }
    return isResized;
  }

  /** Double-clicking a corner fits the width to the widest row (TB-11.4). */
  async fitTableWidth(tableId: Id, width: number): Promise<boolean> {
    const entry = this.#dependencies.index.get(tableId);
    if (!entry || Math.round(width) === entry.w) {
      return false;
    }
    return this.#apply(
      labels.widthFitted(entry.name),
      [{ op: "layout.resize", id: tableId, width: Math.round(width) }],
      tableId,
    );
  }

  /**
   * Collapses tables to their header with their column count, or expands them, as one undo step
   * (TB-13.1: the header's chevron, the Inspector and the right-click menu).
   */
  async setTablesCollapsed(tableIds: readonly Id[], isCollapsed: boolean): Promise<void> {
    const tables = this.#tableBoxes(tableIds);
    if (tables.length === 0) {
      return;
    }
    await this.#apply(
      labels.collapse(
        tables.map((entry) => entry.name),
        isCollapsed,
      ),
      [{ op: "layout.collapse", ids: tables.map((entry) => entry.id), collapsed: isCollapsed }],
      tables[0]!.id,
    );
  }

  /**
   * Locks tables in place or unlocks them, as one undo step (TB-14.1: the header's lock icon,
   * the Inspector's "Locked in place" and the right-click menus). Only the tables whose state
   * changes are named, as in the design preview.
   */
  async setTablesLocked(tableIds: readonly Id[], isLocked: boolean): Promise<void> {
    const tables = this.#tableBoxes(tableIds).filter((entry) => entry.locked !== isLocked);
    if (tables.length === 0) {
      return;
    }
    await this.#apply(
      labels.lock(
        tables.map((entry) => entry.name),
        isLocked,
      ),
      [{ op: "layout.lock", ids: tables.map((entry) => entry.id), locked: isLocked }],
      tables[0]!.id,
    );
  }

  /** Collapses every table to its header, or expands every one, as one undo step (CV-12.1). */
  async setAllTablesCollapsed(isCollapsed: boolean): Promise<void> {
    const tables = this.#dependencies.index.tables;
    const tableIds = tables.map((entry) => entry.id);
    if (tableIds.length === 0) {
      return;
    }
    await this.#apply(
      labels.collapse(
        tables.map((entry) => entry.name),
        isCollapsed,
      ),
      [{ op: "layout.collapse", ids: tableIds, collapsed: isCollapsed }],
    );
  }

  /**
   * Reset all positions (CV-05.2): the core lays every table and note out by relationships, on
   * the snap grid when snapping is on, leaves locked tables where they are and puts every line
   * back on its automatic route, as one undo step. Returns whether the core took it.
   */
  async resetAllPositions(): Promise<boolean> {
    const { session, layout, isEditable } = this.#dependencies;
    if (!isEditable()) {
      return false;
    }
    try {
      await session.layOutDiagram(labels.allPositionsReset, layout.gridStep);
      return true;
    } catch (error) {
      toast.error(messages.tableEditing.notChanged, { description: (error as Error).message });
      return false;
    }
  }

  #nameOf(tableId: Id): string {
    return this.#dependencies.index.get(tableId)?.name ?? "";
  }

  #apply(label: string, operations: Operation[], editedTableId?: Id): Promise<boolean> {
    return applyEdit(this.#dependencies, label, operations, editedTableId);
  }
}

export function provideTableActions(actions: TableActions): TableActions {
  return setContext(contextKey, actions);
}

export function useTableActions(): TableActions {
  return getContext<TableActions>(contextKey);
}
