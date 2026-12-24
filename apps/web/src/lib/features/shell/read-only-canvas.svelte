<script lang="ts" module>
  /** Where an object is on the canvas: what to bring into view and what to select. */
  export type CanvasPlace = {
    /** The tables, group or note in view; the first is selected when no line is. */
    objectIds: readonly string[];
    columnId?: string;
    relationshipId?: string;
  };
</script>

<script lang="ts">
  // A diagram that is only looked at (VH-03.1, SH-01.5): the editor's canvas with pan, zoom, fit,
  // the minimap and selection, and nothing that edits it. The caller starts the session, opens the
  // document in it and closes it. It writes nothing to this browser: neither the view nor the
  // layout is remembered. Only the canvas's view commands are registered, so no shortcut edits.
  import { onDestroy, onMount, type Snippet } from "svelte";

  import {
    createCanvasViewCommands,
    type CanvasViewDependencies,
  } from "#lib/commands/canvas-view-commands.ts";
  import {
    ClipboardActions,
    provideClipboardActions,
  } from "#lib/commands/clipboard-actions.svelte.ts";
  import { CommandRegistry, provideCommandRegistry } from "#lib/commands/command-registry.ts";
  import {
    NoteAndGroupActions,
    provideNoteAndGroupActions,
  } from "#lib/commands/note-and-group-actions.ts";
  import {
    RelationshipActions,
    provideRelationshipActions,
  } from "#lib/commands/relationship-actions.svelte.ts";
  import { isUsedByCodeEditor, matchesShortcut } from "#lib/commands/shortcuts.ts";
  import { TableActions, provideTableActions } from "#lib/commands/table-actions.svelte.ts";
  import type { ChangeMarks } from "#lib/features/canvas-ui/change-marks.ts";
  import { CanvasState, provideCanvasState } from "#lib/features/canvas/canvas-state.svelte.ts";
  import DiagramCanvas from "#lib/features/canvas/diagram-canvas.svelte";
  import { ViewPreferences } from "#lib/features/diagrams/view-preferences.svelte.ts";
  import type { CoreSession } from "#lib/state/core-session.svelte.ts";
  import { DiagramIndex, provideDiagramIndex } from "#lib/state/diagram-index.svelte.ts";
  import { LayoutState, provideLayoutState } from "#lib/state/layout-state.svelte.ts";
  import { RenderCache } from "#lib/state/render-cache.svelte.ts";
  import { SelectionState, provideSelectionState } from "#lib/state/selection-state.svelte.ts";
  import { TableSearch, provideTableSearch } from "#lib/state/table-search.svelte.ts";
  import {
    ViewportState,
    provideViewportState,
    type Viewport,
  } from "#lib/state/viewport-state.svelte.ts";

  type Props = {
    /** The session has the document open and stays the same while this is on the page. */
    session: CoreSession;
    /** What to mark as added, changed or removed (VH-05.2), the same while this is on the page. */
    changeMarks?: ChangeMarks;
    /** Whether something is over it: its shortcuts then do nothing but move between the regions. */
    isCovered?: boolean;
    /** Where to look at first; without it the whole diagram is fitted. */
    startView?: Viewport | null;
    /** Shown beside the canvas, such as the selected table; it reads the canvas's state (context). */
    beside?: Snippet;
    /** Shown in place of the minimap and the canvas controls, with the same context. */
    controls?: Snippet;
  };

  let {
    session,
    changeMarks,
    isCovered = false,
    startView = null,
    beside,
    controls,
  }: Props = $props();

  // svelte-ignore state_referenced_locally
  const openedSession = session;
  const isEditable = () => false;
  const layout = provideLayoutState(new LayoutState({ isRemembered: false }));
  const index = provideDiagramIndex(new DiagramIndex());
  const renderCache = new RenderCache();
  const selection = provideSelectionState(new SelectionState());
  // svelte-ignore state_referenced_locally
  const viewport = provideViewportState(new ViewportState(null, startView));
  const viewPreferences = new ViewPreferences();
  // The canvas reads its actions from context; each refuses to edit through `isEditable`.
  const editing = { session: openedSession, index, selection, layout, isEditable };
  const tables = provideTableActions(new TableActions(editing));
  const notesAndGroups = provideNoteAndGroupActions(new NoteAndGroupActions(editing));
  provideRelationshipActions(new RelationshipActions(editing));
  provideClipboardActions(new ClipboardActions({ ...editing, tables, notesAndGroups }));
  // There is no Tables list to search, so the canvas never dims a table for it.
  provideTableSearch(new TableSearch(async () => []));

  const doNothing = () => {};
  const canvas = provideCanvasState(
    new CanvasState(
      {
        // Without the panels a table and a column have nowhere to open.
        openIssues: doNothing,
        revealTableInList: doNothing,
        editColumn: doNothing,
        selectColumn: (tableId, columnId) => selection.selectColumn(tableId, columnId),
        selectRelationship: (relationshipId) => selection.selectRelationship(relationshipId),
        addNoteAt: doNothing,
        toggleTableCollapsed: doNothing,
        toggleTableLocked: doNothing,
        bendRelationship: async () => false,
        shapeRelationshipLine: async () => false,
        // The canvas view sets the rest, as it does in the editor.
        showTableBox: doNothing,
        resizeTable: async () => {},
        fitTableWidth: doNothing,
        stepTableWidth: doNothing,
        openRelationshipMenu: doNothing,
        startGroupMove: doNothing,
        selectNote: doNothing,
        startNoteResize: doNothing,
        scrollAtEdgeDuring: doNothing,
        stopScrollAtEdge: doNothing,
        diagramPointAt: (pointer) => ({ x: pointer.clientX, y: pointer.clientY }),
      },
      // svelte-ignore state_referenced_locally
      { isViewOnly: true, changeMarks },
    ),
  );

  /** The core sizes the tables with comments shown or not, before the index is read (CO-12.3). */
  async function loadIndex(): Promise<void> {
    await openedSession.setCommentsShown(layout.areCommentsShown).catch(() => {});
    await index.load(openedSession);
  }

  const viewDependencies: CanvasViewDependencies = {
    lineTableIds: (relationshipId) => {
      const line = renderCache.objects.get(relationshipId);
      return line?.kind === "relationship" ? [line.from.table_id, line.to.table_id] : [];
    },
    setCommentsShown: (isShown) => {
      layout.setCommentsShown(isShown);
      void loadIndex().then(() => renderCache.requestRefresh());
    },
    canvas,
    index,
    layout,
    selection,
    viewport,
  };
  const commands = provideCommandRegistry(new CommandRegistry());
  commands.register(...createCanvasViewCommands(viewDependencies));

  /** Set once the index has loaded; the canvas starts its view then. */
  let documentVersion = $state(0);
  let isClosed = false;

  onMount(() => {
    layout.showCommentsAsDiagramSays(openedSession.areCommentsCollapsed);
    void loadIndex().then(() => {
      if (!isClosed) {
        documentVersion = 1;
        // After the canvas has its first view, which it takes in the frame it is drawn in.
        requestAnimationFrame(() => {
          if (placeToLocate && !isClosed) {
            locate(placeToLocate);
          }
        });
      }
    });
  });

  onDestroy(() => {
    isClosed = true;
  });

  /**
   * Draws the document the session has opened in place of the one shown (SH-03.6), keeping pan, zoom
   * and what is selected and still there.
   */
  export async function showReopenedDocument(): Promise<void> {
    await loadIndex();
    selection.forget(selection.selectedIds.filter((id) => index.get(id) === undefined));
    const lineId = selection.selectedRelationshipId;
    if (lineId !== null) {
      await openedSession.objectDetail(lineId).catch(() => selection.forget([lineId]));
    }
    renderCache.requestRefresh();
  }

  /** Where the canvas looks; null before it has a view. */
  export function currentView(): Viewport | null {
    return documentVersion === 0 ? null : { x: viewport.x, y: viewport.y, zoom: viewport.zoom };
  }

  /** What to locate once the document is drawn. */
  let placeToLocate: CanvasPlace | null = null;

  /** Brings a place into view and selects it, as the editor locates a table (CV-08.1). */
  export function locate(place: CanvasPlace): void {
    if (documentVersion === 0) {
      placeToLocate = place;
      return;
    }
    const { objectIds, columnId, relationshipId } = place;
    const [firstId] = objectIds;
    if (relationshipId !== undefined) {
      selection.selectRelationship(relationshipId);
    } else if (firstId !== undefined && index.get(firstId) !== undefined) {
      selection.selectColumn(firstId, columnId ?? null);
    }
    const box = index.boundsOf(objectIds);
    if (box) {
      viewport.centerOn(box);
    }
  }

  function handleShortcut(event: KeyboardEvent) {
    if (isUsedByCodeEditor(event)) {
      return;
    }
    if (matchesShortcut(event, "Mod+S")) {
      // The browser would offer to save the web page, which looks like saving the diagram.
      event.preventDefault();
      return;
    }
    if (!isCovered || event.key === "F6") {
      commands.runShortcut(event);
    }
  }
</script>

<svelte:window onkeydown={handleShortcut} />

<DiagramCanvas
  {session}
  {index}
  {renderCache}
  {documentVersion}
  isOptimizedViewOn={viewPreferences.isOptimizedViewOn}
  {controls}
/>
{@render beside?.()}
