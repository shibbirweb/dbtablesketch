// The parts of a newer app's document this version knows, as the Rust core's reader keeps them
// (`known_parts`, crates/dbtablesketch-core/src/file_format/schema_validation.rs). `readDiagramFile`
// gives a newer document as it is; what compares or rebuilds documents takes this one.
import type { Diagram } from "@dbtablesketch/core-protocol";

import { schema } from "./schema";

type SchemaNode = Record<string, unknown>;

const definitions = schema.$defs as Record<string, SchemaNode>;

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** The node a `$ref` leads to and, of a choice, the first an object has every needed field of. */
function nodeFor(value: unknown, node: SchemaNode): SchemaNode | undefined {
  if (typeof node.$ref === "string") {
    return nodeFor(value, definitions[node.$ref.replace("#/$defs/", "")]!);
  }
  const choices = (node.oneOf ?? node.anyOf) as SchemaNode[] | undefined;
  if (choices) {
    return choices
      .map((choice) => nodeFor(value, choice))
      .find((choice) => choice !== undefined && (!isObject(value) || hasFieldsOf(value, choice)));
  }
  return node;
}

function hasFieldsOf(value: Record<string, unknown>, node: SchemaNode): boolean {
  const properties = node.properties as Record<string, SchemaNode> | undefined;
  return (
    properties !== undefined &&
    ((node.required as string[] | undefined) ?? []).every((field) => field in value) &&
    Object.entries(properties).every(
      ([field, property]) => !("const" in property) || property.const === value[field],
    )
  );
}

function keepKnownParts(value: unknown, node: SchemaNode): unknown {
  const described = nodeFor(value, node);
  if (described === undefined) {
    return value;
  }
  if (Array.isArray(value)) {
    const itemNode = described.items as SchemaNode | undefined;
    return itemNode ? value.map((item) => keepKnownParts(item, itemNode)) : value;
  }
  if (!isObject(value)) {
    return value;
  }
  const properties = (described.properties ?? {}) as Record<string, SchemaNode>;
  const additional = described.additionalProperties;
  const kept: Record<string, unknown> = {};
  for (const [field, fieldValue] of Object.entries(value)) {
    const fieldNode = Object.hasOwn(properties, field) ? properties[field] : additional;
    if (isObject(fieldNode)) {
      kept[field] = keepKnownParts(fieldValue, fieldNode);
    }
  }
  return kept;
}

/** A newer document without the fields this version does not know, at every depth. */
export function knownDiagramParts(diagram: Diagram): Diagram {
  return keepKnownParts(diagram, schema) as Diagram;
}
