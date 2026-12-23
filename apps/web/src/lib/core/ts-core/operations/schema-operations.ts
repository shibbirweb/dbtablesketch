// Schema (namespace) and enum operations. Deleting a schema moves its tables and enums to the
// dialect's default schema; deleting an enum still used by columns fails with `conflict`.
import type { Enum, Schema } from "@dbtablesketch/core-protocol";

import { CoreFailure } from "../core-failure";
import { requireSchemaReference, requireUnusedIds } from "../document-lookup";
import {
  applyFieldChanges,
  checkFields,
  enumFieldChecks,
  isNonEmptyText,
  isRecord,
  schemaFieldChecks,
} from "../field-checks";
import { deleteEnum, deleteSchema } from "./delete-objects";
import { enumTypeName, renameEnumInDefaults, usesEnum } from "./enum-casts";
import type { OperationHandlers } from "./operation-context";

function requireNew<Kind extends object>(value: unknown, where: string): Kind & { id: string } {
  if (!isRecord(value) || !isNonEmptyText(value.id)) {
    throw new CoreFailure("invalid_op", `${where}: a new object needs an id`);
  }
  return value as Kind & { id: string };
}

export const schemaOperations: OperationHandlers = {
  "schema.add": (operation, { document, recorder, change }) => {
    const given = requireNew<Schema>(operation.schema, "schema.add");
    const { id, ...fields } = given;
    checkFields(fields, schemaFieldChecks, "schema.add");
    if (!isNonEmptyText(fields.name)) {
      throw new CoreFailure("invalid_op", "schema.add: a new schema needs a name");
    }
    requireUnusedIds(document, [id]);
    const namespace: Schema = { id, name: fields.name, comment: fields.comment ?? "" };
    recorder.insertAt(document.schema.schemas, document.schema.schemas.length, namespace);
    change.touch(id);
    change.markSchemaChanged();
  },
  "schema.update": (operation, context) => {
    const { document, recorder, change } = context;
    const namespace = document.schema.schemas.find((candidate) => candidate.id === operation.id);
    if (!namespace) {
      throw new CoreFailure("not_found", `Schema ${operation.id} does not exist`, {
        id: operation.id,
      });
    }
    const enumsBefore = document.schema.enums
      .filter((namedEnum) => namedEnum.schema_id === namespace.id)
      .map((namedEnum) => ({
        namedEnum,
        before: enumTypeName(namedEnum, document.schema.schemas),
      }));
    applyFieldChanges(namespace, operation.set, schemaFieldChecks, recorder, "schema.update");
    // Defaults that cast to the schema's enums follow its name.
    for (const { namedEnum, before } of enumsBefore) {
      const after = enumTypeName(namedEnum, document.schema.schemas);
      renameEnumInDefaults(context, namedEnum.id, before, after);
    }
    change.touch(namespace.id);
    change.markSchemaChanged();
  },
  "schema.delete": (operation, context) => {
    deleteSchema(context, operation.id);
  },
  "enum.add": (operation, { document, recorder, change }) => {
    const given = requireNew<Enum>(operation.enum, "enum.add");
    const { id, ...fields } = given;
    checkFields(fields, enumFieldChecks, "enum.add");
    if (!isNonEmptyText(fields.name)) {
      throw new CoreFailure("invalid_op", "enum.add: a new enum needs a name");
    }
    requireUnusedIds(document, [id]);
    const namedEnum: Enum = {
      id,
      schema_id: null,
      values: [],
      comment: "",
      ...(structuredClone(fields) as Partial<Enum>),
      name: fields.name,
    };
    requireSchemaReference(document, namedEnum.schema_id);
    recorder.insertAt(document.schema.enums, document.schema.enums.length, namedEnum);
    change.touch(id);
    change.markSchemaChanged();
  },
  "enum.update": (operation, context) => {
    const { document, recorder, change } = context;
    const namedEnum = document.schema.enums.find((candidate) => candidate.id === operation.id);
    if (!namedEnum) {
      throw new CoreFailure("not_found", `Enum ${operation.id} does not exist`, {
        id: operation.id,
      });
    }
    const before = enumTypeName(namedEnum, document.schema.schemas);
    applyFieldChanges(namedEnum, operation.set, enumFieldChecks, recorder, "enum.update");
    requireSchemaReference(document, namedEnum.schema_id);
    change.touch(namedEnum.id);
    const after = enumTypeName(namedEnum, document.schema.schemas);
    // Columns show the enum's name, so tables using it are touched too, and defaults that cast to
    // the enum follow its name.
    for (const table of document.schema.tables) {
      if (table.columns.some((column) => usesEnum(column, namedEnum.id))) {
        change.touch(table.id);
      }
    }
    renameEnumInDefaults(context, namedEnum.id, before, after);
    change.markSchemaChanged();
  },
  "enum.delete": (operation, context) => {
    deleteEnum(context, operation.id);
  },
};
