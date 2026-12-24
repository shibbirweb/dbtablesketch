// What the canvas and its nodes share while editing (11-ui-architecture.md, Interaction rules):
// the tool, drawing progress (CV-16), drawing a relationship (RL-01), the selected line's route
// for its popup (RL-03), the line under the pointer (RL-04.3) and the columns highlighted lines
// end at (RL-04), and the callbacks nodes and edges call. Created by the canvas and provided to
// its nodes and edges.
import type { Id, RelationshipRoute } from "@dbtablesketch/core-protocol";
import { getContext, setContext, tick } from "svelte";

import {
  changeColor,
  type ChangeMark,
  type ChangeMarks,
  type MarkedKind,
} from "#lib/features/canvas-ui/change-marks.ts";
import type { ScreenPointer } from "#lib/features/canvas-ui/edge-scroll.ts";
import type { HoveredLine } from "#lib/features/canvas-ui/line-hover.ts";
import type { ManualRoute } from "#lib/features/canvas-ui/manual-route.ts";
import type { NoteResizeHandle } from "#lib/features/canvas-ui/note-styles.ts";
import { IdFlags } from "#lib/state/id-flags.svelte.ts";

import { tableColorStyle } from "./table-colors.ts";

export type CanvasTool = "select" | "pan";

export type CanvasCallbacks = {
  /**
   * Double-clicking a table opens it in the Tables list, scrolled to it, as the design preview
   * does (NV-02.3, owner 2026-12-02).
   */
  revealTableInList: (tableId: Id) => void;
  /** The table menu's Show in code (CM-07.1); left out where the page has no such jump. */
  showTableInCode?: (tableId: Id) => void;
  /** The table menu's View docs (DC-07.2); without it, as on a canvas with no editor, no such item. */
  viewTableDocs?: (tableId: Id) => void;
  /**
   * Double-clicking a column opens its table in the Tables list with the column's name field
   * focused and its text selected, as the design preview does.
   */
  editColumn: (tableId: Id, columnId: Id) => void;
  /** A resize gesture moved: the table's left edge and width to draw until it ends (TB-11.3). */
  showTableBox: (tableId: Id, x: number, width: number) => void;
  /** A resize gesture ended: the new left edge and width (TB-11.3). */
  resizeTable: (tableId: Id, x: number, width: number) => Promise<void>;
  /** Adds a note at a diagram point (the canvas menu's Add a note here, SN-01). */
  addNoteAt: (position: { x: number; y: number }) => void;
  /** A table's issue badge opens the Issues panel (CV-23.1). */
  openIssues: () => void;
  /** The header's chevron collapses or expands one table (TB-13.1). */
  toggleTableCollapsed: (tableId: Id) => void;
  /** The header's lock icon unlocks a locked table (TB-14.1). */
  toggleTableLocked: (tableId: Id) => void;
  /** A corner or header edge was double-clicked: fit the width to the widest row (TB-11.4). */
  fitTableWidth: (tableId: Id) => void;
  /** Alt+ArrowLeft or Alt+ArrowRight (TH-04.1, D8): one step narrower or wider. */
  stepTableWidth: (tableId: Id, deltaWidth: number) => void;
  selectColumn: (tableId: Id, columnId: Id) => void;
  selectRelationship: (relationshipId: Id) => void;
  /** A line was dragged (RL-09.2): its new bend point, or null to reset it. */
  bendRelationship: (
    relationshipId: Id,
    bend: { dx: number; dy: number } | null,
  ) => Promise<boolean>;
  /**
   * A handle of a selected line was dragged (RL-12.2): the line's new hand-shaped route, in the
   * file's shape.
   */
  shapeRelationshipLine: (relationshipId: Id, route: RelationshipRoute) => Promise<boolean>;
  /** A line was right-clicked (RL-05): open its context menu at the pointer. */
  openRelationshipMenu: (relationshipId: Id, clientX: number, clientY: number) => void;
  /**
   * A group's header was pressed (GR-03.1): selects the group and, once the pointer moves,
   * moves every table in it, as the design preview does.
   */
  startGroupMove: (event: PointerEvent, groupId: Id) => void;
  /** A note was pressed: selects it, as the design preview does (Svelte Flow drags it). */
  selectNote: (noteId: Id) => void;
  /** One of a selected note's handles was pressed (SN-04): resizes it as the pointer moves. */
  startNoteResize: (event: PointerEvent, noteId: Id, handle: NoteResizeHandle) => void;
  /**
   * A drag started in a node or a line (a table's width, a line's bend): while it is held near
   * the view's edge, the view scrolls as in the design preview, and `follow` applies the drag
   * again at the pointer after each step, until `stopScrollAtEdge`.
   */
  scrollAtEdgeDuring: (pointer: ScreenPointer, follow: (pointer: ScreenPointer) => void) => void;
  stopScrollAtEdge: () => void;
  /** The diagram point under a point on screen. */
  diagramPointAt: (pointer: ScreenPointer) => { x: number; y: number };
};

/**
 * The selected line as its edge drew it, in canvas coordinates, for placing the popup, and what
 * Tidy line needs (RL-12.5).
 */
export type SelectedRoute = {
  relationshipId: Id;
  middle: { x: number; y: number };
  points: { x: number; y: number }[];
  /** Corners of a hand-shaped line after merging; 0 for an automatic line. */
  cornerCount: number;
  /** The tidied route of a hand-shaped line, worked out when asked; null for an automatic line. */
  tidiedRoute: (() => ManualRoute) | null;
};

const contextKey = Symbol("canvas-state");

export class CanvasState {
  tool = $state<CanvasTool>("select");
  /** Tables drawn so far and in all while a large view fills in (CV-16). */
  drawingProgress = $state<{ drawn: number; total: number } | null>(null);
  /** Set while a relationship is drawn from a column's connection point (RL-01). */
  isConnecting = $state(false);
  /** The selected line's route, published by its edge (RL-03.2). */
  selectedRoute = $state.raw<SelectedRoute | null>(null);
  /** A line's bend point while it is dragged, until the core has the new one (RL-09.2). */
  liveBend = $state.raw<{ relationshipId: Id; bend: { dx: number; dy: number } } | null>(null);
  /** A line's hand-shaped route while one of its handles is dragged (RL-12.2). */
  liveRoute = $state.raw<{ relationshipId: Id; route: ManualRoute } | null>(null);
  #hoveredLineFlags = new IdFlags();
  /**
   * The line under the pointer and where the pointer is (RL-04.3), for its tooltip; null while
   * no line is hovered or a gesture is under way, as in the design preview.
   */
  hoveredLine = $state.raw<HoveredLine | null>(null);
  /** The hovered line's id, which changes only when another line is hovered. */
  hoveredRelationshipId = $state<Id | null>(null);

  /**
   * Sets the hovered line. The line itself is drawn highlighted through `isLineHovered`, so a
   * pointer moving along it wakes only the tooltip, and a new line wakes the two lines that
   * change (PF-01.5).
   */
  setHoveredLine(hoveredLine: HoveredLine | null): void {
    this.hoveredLine = hoveredLine;
    const relationshipId = hoveredLine?.relationshipId ?? null;
    if (relationshipId !== this.hoveredRelationshipId) {
      this.hoveredRelationshipId = relationshipId;
      this.#hoveredLineFlags.replace(relationshipId === null ? [] : [relationshipId]);
    }
  }

  /** Whether this line is under the pointer; reactive per line. */
  isLineHovered(relationshipId: Id): boolean {
    return this.#hoveredLineFlags.isOn(relationshipId);
  }

  /** Both end columns of every highlighted line (RL-04, CV-09), highlighted on their rows. */
  // Replaced, never changed in place, so a plain set in raw state is enough.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  highlightedColumnIds = $state.raw<ReadonlySet<Id>>(new Set());
  // Replaced whole, never changed in place; the flags are the reactive part.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  #lassoTableIds: ReadonlySet<Id> = new Set();
  #lassoFlags = new IdFlags();
  /**
   * The tables a lasso touches while it is drawn (SE-01.2), drawn selected by their own nodes
   * through `isInLasso`, so a lasso step updates the tables it adds or drops, not every node in
   * view (PF-01.5). Replaced, never changed in place; not reactive itself.
   */
  get lassoTableIds(): ReadonlySet<Id> {
    return this.#lassoTableIds;
  }

  set lassoTableIds(tableIds: ReadonlySet<Id>) {
    this.#lassoTableIds = tableIds;
    this.#lassoFlags.replace(tableIds);
  }

  /**
   * Ends a drawn lasso: selects the tables it touches through `select`, and keeps them drawn as
   * touched until that selection has reached their nodes, after the current update. Cleared in
   * the same update, every card would drop its selected look and draw it again within one task,
   * hundreds of them at a low zoom (PF-01.5).
   */
  releaseLasso(select: (tableIds: Id[]) => void): void {
    const releasedTableIds = this.#lassoTableIds;
    select([...releasedTableIds]);
    void tick().then(() => {
      if (this.#lassoTableIds === releasedTableIds) {
        // Replaced whole, as every lasso step replaces it.
        // eslint-disable-next-line svelte/prefer-svelte-reactivity
        this.lassoTableIds = new Set();
      }
    });
  }

  /** Whether the lasso being drawn touches this table; reactive per table. */
  isInLasso(tableId: Id): boolean {
    return this.#lassoFlags.isOn(tableId);
  }

  #dimmedFlags = new IdFlags();

  /**
   * Dims these tables and the lines to them (focus mode, CV-21): every other table is drawn
   * plainly. Only the tables that change are drawn again (PF-01.5).
   */
  setDimmedTables(tableIds: Iterable<Id>): void {
    this.#dimmedFlags.replace(tableIds);
  }

  /** Whether this table is dimmed by focus mode; reactive per table. */
  isDimmed(tableId: Id): boolean {
    return this.#dimmedFlags.isOn(tableId);
  }

  /** The canvas zoom, for sizes that stay the same on screen (resize edges, dots). */
  zoom = $state(1);
  /**
   * Whether the tables are drawn as rectangles on one canvas (PF-01.6): below the cut-off zoom
   * with many tables in view, Svelte Flow then holds no table nodes. Set by the canvas.
   */
  isDrawingRectangles = $state(false);
  /** How many issues name each table, for the badge in its header (CV-23.1). */
  issueCountByTable = $state.raw<Readonly<Record<Id, number>>>({});
  /** Whether the document can be edited here (not read-only, not edited in another tab). */
  isEditable = $state(true);
  /** Why the schema waits though tables can be moved (the code has errors, CM-04.7), else null. */
  schemaPauseReason = $state<string | null>(null);
  /** A group whose name field on the canvas should open (the menu, the Inspector, F2; GR-09.2). */
  groupToRename = $state<Id | null>(null);
  /** A note that should open for writing once it is drawn (a new note, the menu; SN-01). */
  noteToEdit = $state<Id | null>(null);
  /** Whether a selected group's toolbar (color, Rename, Delete) is open, as in the preview. */
  isGroupToolbarShown = $state(false);
  readonly callbacks: CanvasCallbacks;
  /**
   * A canvas that is only looked at (a version's page, VH-03.1): never editable, and without the
   * tools, menus and buttons that edit, where a read-only editor shows them disabled.
   */
  readonly isViewOnly: boolean;

  /**
   * What differs between two versions, while they are compared (VH-05.2). The objects' own colors
   * are left out then, so a color always says what happened to an object.
   */
  readonly changeMarks: ChangeMarks | null;

  constructor(
    callbacks: CanvasCallbacks,
    {
      isViewOnly = false,
      changeMarks = null,
    }: { isViewOnly?: boolean; changeMarks?: ChangeMarks | null } = {},
  ) {
    this.changeMarks = changeMarks;
    this.callbacks = callbacks;
    this.isViewOnly = isViewOnly;
    this.isEditable = !isViewOnly;
  }

  /** Whether what the objects say can change here, and not only their places. */
  get isSchemaEditable(): boolean {
    return this.isEditable && this.schemaPauseReason === null;
  }

  /** What compare mode says of an object; undefined when it is the same, and when not comparing. */
  changeOf(kind: MarkedKind, id: Id): ChangeMark | undefined {
    return this.changeMarks?.[kind].get(id);
  }

  /** The CSS color a table, group or line is drawn with: its own, or its mark's. */
  colorOf(kind: MarkedKind, id: Id, color: string | null): string {
    if (this.changeMarks === null) {
      return tableColorStyle(color);
    }
    const change = this.changeOf(kind, id);
    return change ? changeColor(change) : tableColorStyle(null);
  }
}

export function provideCanvasState(state: CanvasState): CanvasState {
  return setContext(contextKey, state);
}

export function useCanvasState(): CanvasState {
  return getContext<CanvasState>(contextKey);
}
