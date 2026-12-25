// The design preview's DBML text (CM-01.1, CM-03, CM-04): the preview keeps its diagram in memory
// with no core, so a core session of its own has the text once the code is first shown. What
// changes on the preview goes there as a whole document, and what the code changes comes back as one
// undo step of the preview. One request runs at a time.
import type { Diagram } from "@dbtablesketch/core-protocol";
import { readDiagramFile, writeDiagramFile } from "@dbtablesketch/file-format";

import type { ExportScopeChoice } from "#lib/features/canvas-ui/export-dialog/export-source.ts";
import type { CodeEvents, CodeSource } from "#lib/features/code-mode/code-source.ts";
import { offeredTypes } from "#lib/features/code-mode/offered-types.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { LayoutState } from "#lib/state/layout-state.svelte.ts";

import {
  changedObjectIds,
  previewContentsAfterCode,
  previewDocument,
  withCoreDetails,
} from "./preview-code-document.ts";
import type { PreviewDiagram } from "./preview-diagram.svelte.ts";
import { documentGroupId } from "./preview-document.ts";

/** The undo step of an edit of the code, named as the core names it. */
const codeStepLabel = "Edit code";

type OpenSession = {
  session: CoreSession;
  /** The core's document. */
  core: Diagram;
  /** The preview's document as the core last had it. */
  last: Diagram;
  /** What `last` was before the core's newest step, when that step came from the preview. */
  beforeStep: string | null;
};

async function readCore(session: CoreSession): Promise<Diagram> {
  const read = readDiagramFile(await session.serialize({ markSaved: false }));
  if (!read.ok) {
    throw new Error(read.problem.message);
  }
  return read.diagram;
}

export class PreviewCodeSource implements CodeSource {
  readonly #diagram: PreviewDiagram;
  readonly #startSession: () => Promise<CoreSession>;
  readonly #layout: Pick<LayoutState, "gridStep">;
  #opened: OpenSession | null = null;
  #events: CodeEvents | null = null;
  #lastTask: Promise<unknown> = Promise.resolve();
  #isShown = false;
  #isStopped = false;

  constructor(
    diagram: PreviewDiagram,
    startSession: () => Promise<CoreSession>,
    layout: Pick<LayoutState, "gridStep">,
  ) {
    this.#diagram = diagram;
    this.#startSession = startSession;
    this.#layout = layout;
  }

  listen(events: CodeEvents): void {
    this.#events = events;
  }

  open(): ReturnType<CodeSource["open"]> {
    this.#isShown = true;
    return this.#enqueue(async () => {
      const { session } = await this.#sendDiagram();
      return session.openCode();
    });
  }

  close(): Promise<void> {
    this.#isShown = false;
    return this.#enqueue(async () => this.#opened?.session.closeCode());
  }

  edit(edit: Parameters<CodeSource["edit"]>[0]): ReturnType<CodeSource["edit"]> {
    return this.#enqueue(async () => {
      const opened = await this.#sendDiagram();
      opened.beforeStep = null;
      const edited = await opened.session.editCode({ ...edit, snap_step: this.#layout.gridStep });
      if (edited.errors.length === 0) {
        await this.#takeOverCode(opened);
      }
      return edited;
    });
  }

  locate(target: Parameters<CodeSource["locate"]>[0]): ReturnType<CodeSource["locate"]> {
    return this.#enqueue(async () => (await this.#sendDiagram()).session.locateCode(target));
  }

  format(editorRevision: number): ReturnType<CodeSource["format"]> {
    return this.#enqueue(async () =>
      (await this.#sendDiagram()).session.formatCode(editorRevision),
    );
  }

  wholeText(): Promise<string> {
    return this.#enqueue(async () => (await this.#sendDiagram()).session.wholeCode());
  }

  /** The DBML file of a part of the diagram, or of all of it (CM-10.1). */
  dbmlFile(choice: ExportScopeChoice): Promise<ArrayBuffer> {
    return this.#enqueue(async () => {
      const { session } = await this.#sendDiagram();
      const { tables } = this.#diagram;
      const scope =
        choice.scope === "selection"
          ? { ids: choice.selectedTableIds }
          : choice.scope === "group" && choice.groupId
            ? { ids: [documentGroupId(tables, choice.groupId)] }
            : "all";
      return (await session.exportFile("dbml", scope, {})).bytes;
    });
  }

  types(): ReturnType<CodeSource["types"]> {
    return this.#enqueue(async () => {
      const { session } = await this.#sendDiagram();
      return offeredTypes(await session.typeCatalog(this.#diagram.dialect));
    });
  }

  /** The preview changed, or undid a change: the text follows while it is shown. */
  followDiagram(): void {
    if (this.#isShown) {
      this.#enqueue(() => this.#sendDiagram()).catch(() => undefined);
    }
  }

  /** The page is left. */
  stop(): void {
    this.#isStopped = true;
    this.#opened?.session.close();
  }

  #enqueue<Result>(task: () => Promise<Result>): Promise<Result> {
    const result = this.#lastTask.then(task);
    this.#lastTask = result.catch(() => undefined);
    return result;
  }

  /** Gives the core the preview's diagram, when it does not have it as it is. */
  async #sendDiagram(): Promise<OpenSession> {
    const current = previewDocument(this.#diagram);
    if (this.#opened === null) {
      const session = await this.#startSession();
      if (this.#isStopped) {
        session.close();
        throw new Error("The page was left");
      }
      if (this.#events) {
        session.listenToCode(this.#events);
      }
      await session.open(
        new TextEncoder().encode(writeDiagramFile(current)).buffer as ArrayBuffer,
        "dbtablesketch",
      );
      this.#opened = { session, core: await readCore(session), last: current, beforeStep: null };
      return this.#opened;
    }
    const opened = this.#opened;
    const currentText = JSON.stringify(current);
    const lastText = JSON.stringify(opened.last);
    if (currentText !== lastText) {
      if (currentText === opened.beforeStep) {
        // The preview went one step back: the core's own undo gives every line back as it was.
        await opened.session.undo();
        opened.beforeStep = null;
      } else {
        const document = withCoreDetails(current, opened.last, opened.core);
        await opened.session.apply("Edit the design preview", [
          { op: "document.replace", json: writeDiagramFile(document) },
        ]);
        opened.beforeStep = lastText;
      }
      opened.last = current;
      opened.core = await readCore(opened.session);
    }
    return opened;
  }

  /** Makes on the preview what the code changed in the core, as one undo step. */
  async #takeOverCode(opened: OpenSession): Promise<void> {
    const before = opened.core;
    const after = await readCore(opened.session);
    const contents = previewContentsAfterCode(this.#diagram, before, after);
    opened.core = after;
    if (contents === null) {
      return;
    }
    this.#diagram.applyCode(contents, codeStepLabel);
    opened.last = this.#lastAfterCode(opened.last, before, after);
  }

  /**
   * The preview's document as the core has it now: what the code changed as the preview shows it,
   * and the rest as it was sent, so a change made on the preview meanwhile is still sent.
   */
  #lastAfterCode(last: Diagram, before: Diagram, after: Diagram): Diagram {
    const shown = previewDocument(this.#diagram);
    const changedIds = changedObjectIds(before, after);
    const schema = { ...shown.schema };
    for (const kind of Object.keys(schema) as (keyof Diagram["schema"])[]) {
      const lastById = new Map<string, { id: string }>(
        last.schema[kind].map((object) => [object.id, object]),
      );
      const objects: { id: string }[] = shown.schema[kind].map((object) =>
        changedIds.has(object.id) ? object : (lastById.get(object.id) ?? object),
      );
      Object.assign(schema, { [kind]: objects });
    }
    // The code changes no setting, so one chosen meanwhile is still to be sent.
    return { ...shown, settings: last.settings, schema };
  }
}
