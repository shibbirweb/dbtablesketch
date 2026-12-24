// Keeps a diagram's editor open while the diagram's docs show in the same tab (DC-01.3). The editor
// and the docs are two routes, and an editor that closes with its route would take its core session,
// tab lock, undo steps and unsaved changes with it. So the editor's route only names its component,
// and the layout above both routes (editor-host.svelte) shows it, and skips it while the docs show.
// Any other page, and another diagram, closes it.
import type { Diagram } from "@dbtablesketch/core-protocol";
import { getContext, setContext, untrack, type Component } from "svelte";

const contextKey = Symbol("editor-host");

const editorRouteIds: ReadonlySet<string> = new Set(["/d/[id]", "/draw/d/[id]"]);
const docsRouteIds: ReadonlySet<string> = new Set([
  "/d/[id]/docs/[...tablePath]",
  "/draw/d/[id]/docs/[...tablePath]",
]);

/** What an open editor gives the docs: its diagram as it is now, with what is not saved yet. */
export type OpenDiagram = {
  readonly diagramId: string;
  /** Another one after every change, so the docs know when to read again. */
  readonly documentVersion: string;
  readDocument(): Promise<Diagram>;
};

/** A page of the app: its route and the diagram it is about. */
export type DiagramRoute = {
  route: { id: string | null };
  params: Record<string, string | undefined> | null;
};

type KeptEditor = { Editor: Component; diagramId: string };

export class EditorHost {
  readonly #shownPage: () => DiagramRoute;
  #kept = $state.raw<KeptEditor | null>(null);
  /** Set by the editor once its diagram is open. */
  openDiagram = $state.raw<OpenDiagram | null>(null);

  constructor(shownPage: () => DiagramRoute) {
    this.#shownPage = shownPage;
  }

  /** The docs show, in front of the editor if there is one. */
  get isBehindDocs(): boolean {
    return docsRouteIds.has(this.#shownPage().route.id ?? "");
  }

  /** The editor to have on the page, shown or behind the docs. */
  get Editor(): Component | null {
    const page = this.#shownPage();
    const isKept =
      this.#kept !== null && this.#kept.diagramId === page.params?.id && isOfDiagram(page);
    return isKept ? this.#kept!.Editor : null;
  }

  /** The editor's route shows its component. */
  show(Editor: Component, diagramId: string): void {
    const kept = untrack(() => this.#kept);
    if (kept?.Editor !== Editor || kept.diagramId !== diagramId) {
      this.#kept = { Editor, diagramId };
      this.openDiagram = null;
    }
  }

  /** Forgets an editor that closed, so that the docs opened later do not start it again. */
  forgetClosedEditor(): void {
    if (this.#kept !== null && this.Editor === null) {
      this.#kept = null;
      this.openDiagram = null;
    }
  }

  /**
   * Whether the editor stays open on the way to `target`, so leaving asks nothing: from the editor
   * to its diagram's docs, inside them, and back.
   */
  keepsEditorOnWayTo(target: DiagramRoute | null): boolean {
    return (
      target !== null &&
      this.Editor !== null &&
      target.params?.id === this.#kept?.diagramId &&
      isOfDiagram(target) &&
      (this.isBehindDocs || docsRouteIds.has(target.route.id ?? ""))
    );
  }
}

/** The editor's page or one of the docs', the only pages an editor stays open on. */
function isOfDiagram({ route }: DiagramRoute): boolean {
  return route.id !== null && (editorRouteIds.has(route.id) || docsRouteIds.has(route.id));
}

export function provideEditorHost(host: EditorHost): EditorHost {
  return setContext(contextKey, host);
}

export function useEditorHost(): EditorHost {
  return getContext<EditorHost>(contextKey);
}
