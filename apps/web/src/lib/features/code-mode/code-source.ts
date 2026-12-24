// What code mode needs of the core that has the DBML text (09-core-interface.md, Code mode): the open
// document's, or the design preview's own.
import type { EventPayload, RequestPayload, RequestResult } from "@dbtablesketch/core-protocol";

import type { OfferedType } from "./dbml-completions.ts";

/** An edit of the text at a revision. */
export type CodeEdit = Pick<RequestPayload<"dbml.edit">, "changes" | "editor_revision">;

export type CodeEvents = {
  onEdits: (event: EventPayload<"dbml.edits">) => void;
  onDiagnostics: (event: EventPayload<"dbml.diagnostics">) => void;
  onRewritten: (event: EventPayload<"dbml.rewritten">) => void;
};

export type CodeSource = {
  /** The diagram as DBML; from now on an editor shows it. */
  open: () => Promise<RequestResult<"dbml.get">>;
  /** No editor shows the text any more. */
  close: () => Promise<void>;
  /** Changes the text, and with it the diagram. The request is sent before this returns. */
  edit: (edit: CodeEdit) => Promise<RequestResult<"dbml.edit">>;
  /** The block of a table, or the one at a place of the text (CM-07). */
  locate: (target: RequestPayload<"dbml.locate">) => Promise<RequestResult<"dbml.locate">>;
  /** The types of the diagram's dialect, for autocomplete (CM-06.2). */
  types: () => Promise<readonly OfferedType[]>;
  /** Hears what the core says of the text, for as long as the page is open. */
  listen: (events: CodeEvents) => void;
};
