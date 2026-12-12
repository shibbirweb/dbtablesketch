// Proves the `Operation` type ts-rs generates from the Rust core (`./generated/`) exactly the same
// as the hand-written one in `./operations.ts` (CR-03.13). A mismatch is a compile error in
// `bun run check`. `Exact` alone lets a type with an extra optional field pass (each type is still
// assignable to the other), so every payload and every object inside one is also compared by its
// field names.
import { expect, test } from "vitest";

import type { Exact } from "./exact";
import type { NewColumn as GeneratedNewColumn } from "./generated/NewColumn";
import type { NewGroup as GeneratedNewGroup } from "./generated/NewGroup";
import type { NewNote as GeneratedNewNote } from "./generated/NewNote";
import type { NewRelationship as GeneratedNewRelationship } from "./generated/NewRelationship";
import type { NewTable as GeneratedNewTable } from "./generated/NewTable";
import type { Operation as GeneratedOperation } from "./generated/Operation";
import type { Position as GeneratedPosition } from "./generated/Position";
import type { Operation, OperationMap, OperationType } from "./operations";

/** Whether both types are exact and have the same field names. */
type IsSameShape<Generated, HandWritten> = [Generated] extends [HandWritten]
  ? [HandWritten] extends [Generated]
    ? [keyof Generated] extends [keyof HandWritten]
      ? [keyof HandWritten] extends [keyof Generated]
        ? true
        : false
      : false
    : false
  : false;

/** `true` when both types have the same shape, otherwise `never`. */
type SameShape<Generated, HandWritten> =
  IsSameShape<Generated, HandWritten> extends true ? true : never;

/** The payload of one generated operation, without `op`. */
type GeneratedPayload<Type extends OperationType> = Omit<
  Extract<GeneratedOperation, { op: Type }>,
  "op"
>;

/** The field of a payload that holds an object (`set`, `table`, `column`, ...), if it has one. */
type ObjectField<Payload> = {
  [Field in keyof Payload]-?: NonNullable<Payload[Field]> extends readonly unknown[]
    ? never
    : NonNullable<Payload[Field]> extends object
      ? Field
      : never;
}[keyof Payload];

/** The operations whose generated payload, or an object field in it, differs from its own. */
type MismatchedOperations = {
  [Type in OperationType]: false extends
    | IsSameShape<GeneratedPayload<Type>, OperationMap[Type]>
    | {
        [Field in ObjectField<OperationMap[Type]>]: Field extends keyof GeneratedPayload<Type>
          ? IsSameShape<
              NonNullable<GeneratedPayload<Type>[Field]>,
              NonNullable<OperationMap[Type][Field]>
            >
          : false;
      }[ObjectField<OperationMap[Type]>]
    ? Type
    : never;
}[OperationType];

type HandWrittenNewTable = OperationMap["table.add"]["table"];

const generatedOperationsMatch = {
  operation: true satisfies Exact<GeneratedOperation, Operation>,
  operationNames: true satisfies Exact<GeneratedOperation["op"], OperationType>,
  everyPayload: true satisfies [MismatchedOperations] extends [never] ? true : never,
  newTable: true satisfies SameShape<GeneratedNewTable, HandWrittenNewTable>,
  newTableColumn: true satisfies SameShape<
    GeneratedNewColumn,
    NonNullable<HandWrittenNewTable["columns"]>[number]
  >,
  newColumn: true satisfies SameShape<GeneratedNewColumn, OperationMap["column.add"]["column"]>,
  newRelationship: true satisfies SameShape<
    GeneratedNewRelationship,
    OperationMap["relationship.add"]["relationship"]
  >,
  newGroup: true satisfies SameShape<GeneratedNewGroup, OperationMap["group.add"]["group"]>,
  newNote: true satisfies SameShape<GeneratedNewNote, OperationMap["note.add"]["note"]>,
  position: true satisfies SameShape<
    GeneratedPosition,
    NonNullable<OperationMap["table.add"]["position"]>
  >,
  recordCell: true satisfies SameShape<
    GeneratedPayload<"records.update_cells">["cells"][number],
    OperationMap["records.update_cells"]["cells"][number]
  >,
  objectMove: true satisfies SameShape<
    GeneratedPayload<"layout.move">["moves"][number],
    OperationMap["layout.move"]["moves"][number]
  >,
};

test("CR-03.13 the generated Operation is exactly the hand-written one", () => {
  expect(Object.values(generatedOperationsMatch).every((matches) => matches)).toBe(true);
});
