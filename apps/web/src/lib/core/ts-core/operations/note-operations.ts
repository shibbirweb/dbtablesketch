// Sticky note operations (06-data-model.md, Sticky note). A new note is yellow, medium text, at
// its position or 0, 0, with the default size.
import type { Note } from "@dbtablesketch/core-protocol";

import { CoreFailure } from "../core-failure";
import { requireGroupReference, requireUnusedIds } from "../document-lookup";
import {
  applyFieldChanges,
  checkFields,
  isNonEmptyText,
  isRecord,
  noteFieldChecks,
} from "../field-checks";
import { defaultNoteSize } from "../geometry";
import { deleteNote } from "./delete-objects";
import type { OperationHandlers } from "./operation-context";
import { requirePosition } from "./table-operations";

export const defaultNoteColor = "yellow";

export const noteOperations: OperationHandlers = {
  "note.add": (operation, { document, recorder, change }) => {
    if (!isRecord(operation.note) || !isNonEmptyText(operation.note.id)) {
      throw new CoreFailure("invalid_op", "note.add: a new note needs an id");
    }
    const { id, ...fields } = operation.note;
    checkFields(fields, noteFieldChecks, "note.add");
    requireUnusedIds(document, [id]);
    const note: Note = {
      id,
      name: null,
      content: "",
      color: defaultNoteColor,
      font_size: "m",
      group_id: null,
      ...structuredClone(fields),
    };
    requireGroupReference(document, note.group_id);
    const position = requirePosition(operation.position, "note.add") ?? { x: 0, y: 0 };
    recorder.insertAt(document.schema.notes, document.schema.notes.length, note);
    recorder.setField(document.layout.notes, id, { ...position, ...defaultNoteSize });
    change.touch(id);
    if (note.group_id) {
      change.touch(note.group_id);
    }
  },
  "note.update": (operation, { document, recorder, change }) => {
    const note = document.schema.notes.find((candidate) => candidate.id === operation.id);
    if (!note) {
      throw new CoreFailure("not_found", `Note ${operation.id} does not exist`, {
        id: operation.id,
      });
    }
    const previousGroup = note.group_id;
    applyFieldChanges(note, operation.set, noteFieldChecks, recorder, "note.update");
    requireGroupReference(document, note.group_id);
    change.touch(
      note.id,
      ...[previousGroup, note.group_id].filter((groupId): groupId is string => groupId !== null),
    );
  },
  "note.delete": (operation, context) => {
    deleteNote(context, operation.id);
  },
};
