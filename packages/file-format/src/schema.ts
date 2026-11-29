// The format's JSON Schema (packages/file-format/schema), compiled once: a strict validator for
// the current version and a lenient one for files from a newer version, which only checks that
// the parts this version knows still have the shapes it can show.
import Ajv2020, { type ErrorObject, type ValidateFunction } from "ajv/dist/2020";
import addFormats from "ajv-formats";

import diagramSchema from "../schema/dbtablesketch.schema.json";

/** The published JSON Schema of the current format version. */
export const schema: Readonly<Record<string, unknown>> = diagramSchema;

/** The most problems one check reports; a broken file can have thousands. */
const problemLimit = 20;

/** A copy of the schema that allows unknown fields and any format_version. */
function lenientCopy(node: unknown): unknown {
  if (Array.isArray(node)) {
    return node.map(lenientCopy);
  }
  if (node === null || typeof node !== "object") {
    return node;
  }
  const copy: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node)) {
    if (key === "additionalProperties" && value === false) {
      continue;
    }
    copy[key] = lenientCopy(value);
  }
  return copy;
}

function lenientSchema(): Record<string, unknown> {
  const copy = lenientCopy(diagramSchema) as Record<string, unknown> & {
    properties: Record<string, unknown>;
  };
  // Compiled on its own Ajv instance, so it can drop the published id.
  delete copy.$id;
  copy.properties.format_version = { type: "integer", minimum: 0 };
  return copy;
}

function compile(schemaToCompile: Record<string, unknown>): ValidateFunction {
  const ajv = new Ajv2020({ allErrors: true, strict: true, allowUnionTypes: true });
  addFormats(ajv);
  return ajv.compile(schemaToCompile);
}

let strictValidator: ValidateFunction | null = null;
let lenientValidator: ValidateFunction | null = null;

/** One line per problem, such as `/schema/tables/0/name: must be string`. */
function describeErrors(errors: ErrorObject[] | null | undefined): string[] {
  const lines = (errors ?? []).map((error) => {
    const where = error.instancePath || "/";
    const extra =
      error.keyword === "additionalProperties"
        ? ` (${String((error.params as { additionalProperty?: string }).additionalProperty)})`
        : "";
    return `${where}: ${error.message ?? "is not valid"}${extra}`;
  });
  return [...new Set(lines)].slice(0, problemLimit);
}

/** Where a document breaks the current format's schema; empty when it follows it. */
export function schemaProblems(document: unknown): string[] {
  strictValidator ??= compile(diagramSchema);
  return strictValidator(document) ? [] : describeErrors(strictValidator.errors);
}

/** Where a newer document breaks the shapes this version can show; empty when it can be shown. */
export function lenientSchemaProblems(document: unknown): string[] {
  lenientValidator ??= compile(lenientSchema());
  return lenientValidator(document) ? [] : describeErrors(lenientValidator.errors);
}
