// Group operations. Membership lives on the members (`table.group_id`, `note.group_id`), so a
// table is in one group at most (06-data-model.md, Group). A new group without a layout entry is
// placed around its members.
import type { Diagram, Group, Id } from "@dbtablesketch/core-protocol";

import type { ChangeRecorder } from "../change-recorder";
import { CoreFailure } from "../core-failure";
import { collectObjectIds, requireUnusedIds } from "../document-lookup";
import {
  applyFieldChanges,
  checkFields,
  groupFieldChecks,
  isNonEmptyText,
  isRecord,
} from "../field-checks";
import { defaultGroupSize, indexEntryFor } from "../geometry";
import { deleteGroup } from "./delete-objects";
import type { ChangeTracker, OperationHandlers } from "./operation-context";

const groupPadding = 40;

function requireGroup(document: Diagram, groupId: Id): Group {
  const group = document.schema.groups.find((candidate) => candidate.id === groupId);
  if (!group) {
    throw new CoreFailure("not_found", `Group ${groupId} does not exist`, { id: groupId });
  }
  return group;
}

function requireMembers(document: Diagram, memberIds: unknown): Id[] {
  if (!Array.isArray(memberIds)) {
    throw new CoreFailure("invalid_op", "member_ids must be a list of table and note ids");
  }
  const kinds = collectObjectIds(document);
  for (const id of memberIds) {
    const kind = kinds.get(id);
    if (!kind) {
      throw new CoreFailure("not_found", `Object ${String(id)} does not exist`, { id });
    }
    if (kind !== "table" && kind !== "note") {
      throw new CoreFailure("invalid_op", `Only tables and notes join groups, not a ${kind}`, {
        id,
      });
    }
  }
  return memberIds as Id[];
}

/** Puts exactly `memberIds` in the group: listed members join, others leave. */
function setMembers(
  document: Diagram,
  recorder: ChangeRecorder,
  change: ChangeTracker,
  groupId: Id,
  memberIds: Id[],
): void {
  const wanted = new Set(memberIds);
  for (const member of [...document.schema.tables, ...document.schema.notes]) {
    const inGroup = member.group_id === groupId;
    if (wanted.has(member.id) && !inGroup) {
      if (member.group_id) {
        change.touch(member.group_id);
      }
      recorder.setField(member, "group_id", groupId);
      change.touch(member.id);
    } else if (!wanted.has(member.id) && inGroup) {
      recorder.setField(member, "group_id", null);
      change.touch(member.id);
    }
  }
}

export const groupOperations: OperationHandlers = {
  "group.add": (operation, { document, recorder, change }) => {
    if (!isRecord(operation.group) || !isNonEmptyText(operation.group.id)) {
      throw new CoreFailure("invalid_op", "group.add: a new group needs an id and a name");
    }
    const { id, ...fields } = operation.group;
    checkFields(fields, groupFieldChecks, "group.add");
    if (typeof fields.name !== "string") {
      throw new CoreFailure("invalid_op", "group.add: a new group needs a name");
    }
    requireUnusedIds(document, [id]);
    const memberIds = requireMembers(document, operation.member_ids);
    const group: Group = {
      id,
      name: fields.name,
      color: null,
      comment: "",
      ...(structuredClone(fields) as Partial<Group>),
    };
    recorder.insertAt(document.schema.groups, document.schema.groups.length, group);
    const boxes = memberIds.flatMap((memberId) => {
      const entry = indexEntryFor(document, memberId);
      return entry ? [entry] : [];
    });
    const layout =
      boxes.length > 0
        ? {
            x: Math.min(...boxes.map((box) => box.x)) - groupPadding,
            y: Math.min(...boxes.map((box) => box.y)) - groupPadding,
            width:
              Math.max(...boxes.map((box) => box.x + box.w)) -
              Math.min(...boxes.map((box) => box.x)) +
              groupPadding * 2,
            height:
              Math.max(...boxes.map((box) => box.y + box.h)) -
              Math.min(...boxes.map((box) => box.y)) +
              groupPadding * 2,
            collapsed: false,
          }
        : { x: 0, y: 0, ...defaultGroupSize, collapsed: false };
    recorder.setField(document.layout.groups, id, layout);
    setMembers(document, recorder, change, id, memberIds);
    change.touch(id);
    change.markSchemaChanged();
  },
  "group.update": (operation, { document, recorder, change }) => {
    const group = requireGroup(document, operation.id);
    applyFieldChanges(group, operation.set, groupFieldChecks, recorder, "group.update");
    change.touch(group.id);
    change.markSchemaChanged();
  },
  "group.delete": (operation, context) => {
    if (operation.members !== "keep_members" && operation.members !== "delete_members") {
      throw new CoreFailure(
        "invalid_op",
        'group.delete: members must be "keep_members" or "delete_members"',
      );
    }
    deleteGroup(context, requireGroup(context.document, operation.id), operation.members);
  },
  "group.move": (operation, { document, recorder, change }) => {
    const group = requireGroup(document, operation.id);
    const groups = document.schema.groups;
    const largest = groups.length - 1;
    if (!Number.isInteger(operation.index) || operation.index < 0 || operation.index > largest) {
      throw new CoreFailure(
        "invalid_op",
        `group.move: index must be a whole number from 0 to ${largest}`,
      );
    }
    const position = groups.indexOf(group);
    if (position !== operation.index) {
      recorder.insertAt(groups, operation.index, recorder.removeAt(groups, position));
    }
    // Every group, so the change carries the new order of groups.
    change.touch(...groups.map((candidate) => candidate.id));
    change.markSchemaChanged();
  },
  "group.set_members": (operation, { document, recorder, change }) => {
    const group = requireGroup(document, operation.id);
    setMembers(
      document,
      recorder,
      change,
      group.id,
      requireMembers(document, operation.member_ids),
    );
    change.touch(group.id);
    change.markSchemaChanged();
  },
};
