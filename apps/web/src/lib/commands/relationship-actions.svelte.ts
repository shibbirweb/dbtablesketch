// Relationship actions for the editor (RL-01 to RL-10): each one is a `session.apply` with core
// operations, so it is one undo step and the UI never edits the document (D14). The canvas (a
// drawn line, its popup, its context menu, a dragged bend) and a column's Link to call these.
import type {
  Id,
  ReferentialAction,
  Relationship,
  RelationshipRoute,
} from "@dbtablesketch/core-protocol";
import { getContext, setContext } from "svelte";

import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { newObjectId } from "#lib/core";
import {
  cardinalityOperations,
  newRelationshipOperation,
  type Cardinality,
  type LeftEnd,
  type LinkEnd,
} from "#lib/features/canvas/relationship-kinds.ts";
import { messages } from "#lib/i18n/en.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import type { SelectionState } from "#lib/state/selection-state.svelte.ts";

import { applyEdit, isSchemaEditable } from "./apply-edit.ts";
import type { SchemaPause } from "./schema-pause.ts";

const labels = messages.relationshipEditing.labels;
const contextKey = Symbol("relationship-actions");

type Dependencies = {
  session: CoreSession;
  selection: SelectionState;
  isEditable: () => boolean;
  /** Why the schema cannot change now though the diagram can (CM-04.7). */
  schemaPause?: SchemaPause;
};

export class RelationshipActions {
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

  #apply(label: string, operations: Parameters<typeof applyEdit>[2]): Promise<boolean> {
    return applyEdit(this.#dependencies, label, operations);
  }

  /** One relationship's full detail (`object.get`), or null when it is gone. */
  async relationship(relationshipId: Id): Promise<Relationship | null> {
    const detail = await this.#dependencies.session.objectDetail(relationshipId).catch(() => null);
    return detail?.kind === "relationship" ? detail.relationship : null;
  }

  /**
   * Links two columns (RL-01.1): the end that is not a primary key holds the foreign key when the
   * other is one, otherwise the source does. The same column, or columns linked already, make
   * nothing (RL-01.2). The new line is selected, so its popup opens, unless `isSelected` is false
   * (the Issues panel's Link to fix, EX-12.5, which selects nothing in the design preview).
   * Returns its id.
   */
  async link(
    source: LinkEnd,
    target: LinkEnd,
    names: { source: string; target: string },
    isAlreadyLinked: boolean,
    isSelected = true,
  ): Promise<Id | null> {
    if (isAlreadyLinked) {
      toast(messages.alreadyLinked);
      return null;
    }
    const relationshipId = newObjectId();
    const operation = newRelationshipOperation(source, target, relationshipId);
    if (!operation) {
      return null;
    }
    // The label names the foreign key's column first, as the design preview's does.
    const isSourceTheForeignKey =
      operation.op === "relationship.add" &&
      operation.relationship.from.column_ids[0] === source.columnId;
    const isAdded = await this.#apply(
      isSourceTheForeignKey
        ? labels.add(names.source, names.target)
        : labels.add(names.target, names.source),
      [operation],
    );
    if (!isAdded) {
      return null;
    }
    if (isSelected) {
      this.#dependencies.selection.selectRelationship(relationshipId);
    }
    this.#dependencies.session.announcer.say(
      messages.relationshipEditing.added(names.source, names.target),
    );
    return relationshipId;
  }

  /** The kind as the popup shows it, from its left and right ends (RL-02.1). */
  async setCardinality(
    relationship: Relationship,
    choice: Cardinality,
    leftEnd: LeftEnd,
  ): Promise<void> {
    const operations = cardinalityOperations(relationship, choice, leftEnd);
    if (operations.length > 0) {
      await this.#apply(labels.kind(choice === "1:1"), operations);
    }
  }

  /** Whether one side may have no match on the other (RL-03.1, RL-10.2). */
  async setOptional(
    relationship: Relationship,
    side: "from" | "to",
    isOptional: boolean,
  ): Promise<void> {
    const field = side === "from" ? "from_optional" : "to_optional";
    await this.#apply(labels.change, [
      { op: "relationship.update", id: relationship.id, set: { [field]: isOptional } },
    ]);
  }

  /** On delete or on update (RL-07.1); null is the database's default. */
  async setAction(
    relationship: Relationship,
    which: "on_delete" | "on_update",
    action: ReferentialAction | null,
  ): Promise<void> {
    if (relationship[which] === action) {
      return;
    }
    await this.#apply(labels.change, [
      { op: "relationship.update", id: relationship.id, set: { [which]: action } },
    ]);
  }

  /**
   * The line's color (RL-13.1): a hex value, as tables store theirs, or null for the default
   * line color. Nothing changes when the color is the same.
   */
  async setColor(relationship: Relationship, color: string | null): Promise<void> {
    if ((relationship.color?.toLowerCase() ?? null) === (color?.toLowerCase() ?? null)) {
      return;
    }
    await this.#apply(labels.change, [
      { op: "relationship.update", id: relationship.id, set: { color } },
    ]);
  }

  /** Moves the foreign key to the other end (RL-03.1, one-to-one). */
  async swapEnds(relationshipId: Id): Promise<void> {
    await this.#apply(labels.swap, [{ op: "relationship.swap", id: relationshipId }]);
  }

  /** Deletes a relationship as one undo step (RL-03.1, RL-05.1). */
  async deleteRelationship(relationshipId: Id): Promise<boolean> {
    const isDeleted = await this.#apply(labels.delete, [
      { op: "relationship.delete", id: relationshipId },
    ]);
    if (isDeleted) {
      this.#dependencies.selection.forget([relationshipId]);
      this.#dependencies.session.announcer.say(messages.relationshipEditing.deleted);
    }
    return isDeleted;
  }

  /** Reverses which way the selected line's dashes flow, or puts them back (RL-04.2). */
  async setFlowReversed(relationshipId: Id, isReversed: boolean): Promise<boolean> {
    return this.#apply(labels.reverseFlow, [
      { op: "layout.flow", id: relationshipId, reversed: isReversed },
    ]);
  }

  /** Moves the line's bend point, or resets the line with null (RL-09.2). */
  async setBend(relationshipId: Id, bend: { dx: number; dy: number } | null): Promise<boolean> {
    return this.#apply(bend ? labels.bend : labels.resetBend, [
      { op: "layout.bend", id: relationshipId, bend },
    ]);
  }

  /**
   * Shapes the line by hand (RL-12.2, one undo step per drag of a handle), or puts it back on
   * its automatic route with null.
   */
  async setRoute(relationshipId: Id, route: RelationshipRoute | null): Promise<boolean> {
    return this.#apply(route ? labels.bend : labels.resetBend, [
      { op: "layout.route", id: relationshipId, route },
    ]);
  }

  /**
   * Tidy line (RL-12.5): the line redrawn with the fewest corners that cross no table, as one
   * undo step, as the design preview names it.
   */
  async tidyLine(relationshipId: Id, route: RelationshipRoute): Promise<boolean> {
    return this.#apply(labels.tidy, [{ op: "layout.route", id: relationshipId, route }]);
  }
}

export function provideRelationshipActions(actions: RelationshipActions): RelationshipActions {
  return setContext(contextKey, actions);
}

export function useRelationshipActions(): RelationshipActions {
  return getContext<RelationshipActions>(contextKey);
}
