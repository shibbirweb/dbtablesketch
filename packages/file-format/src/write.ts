// Writes a diagram file (docs/plans/06-data-model.md, File format): 2-space indentation, a final
// newline and a stable key order taken from the schema, so the same diagram always gives the same
// bytes and files diff well in git (CR-06.1).
import type { Diagram } from "@dbtablesketch/core-protocol";

import { currentFormatVersion } from "./format";
import { schema, schemaProblems } from "./schema";

type SchemaNode = Record<string, unknown>;

const definitions = schema.$defs as Record<string, SchemaNode>;

function resolve(node: SchemaNode | undefined): SchemaNode | undefined {
  let current = node;
  while (current && typeof current.$ref === "string") {
    current = definitions[current.$ref.replace("#/$defs/", "")];
  }
  return current;
}

/** Whether a value has exactly the keys an object branch allows and needs, with its constants. */
function fitsBranch(value: Record<string, unknown>, branch: SchemaNode): boolean {
  const properties = branch.properties as Record<string, SchemaNode> | undefined;
  if (!properties) {
    return false;
  }
  const required = (branch.required as string[] | undefined) ?? [];
  const keys = Object.keys(value);
  return (
    required.every((key) => key in value) &&
    keys.every((key) => key in properties) &&
    keys.every((key) => !("const" in properties[key]!) || properties[key]!.const === value[key])
  );
}

/** The schema node that describes `value`, choosing among anyOf and oneOf branches. */
function nodeFor(value: unknown, node: SchemaNode | undefined): SchemaNode | undefined {
  const resolved = resolve(node);
  const branches = (resolved?.oneOf ?? resolved?.anyOf) as SchemaNode[] | undefined;
  if (!branches) {
    return resolved;
  }
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }
  const objectValue = value as Record<string, unknown>;
  return branches
    .map((branch) => resolve(branch))
    .find((branch) => branch !== undefined && fitsBranch(objectValue, branch));
}

function compareCodeUnits(first: string, second: string): number {
  if (first === second) {
    return 0;
  }
  return first < second ? -1 : 1;
}

/** Keys in schema order; map keys (and any key the schema does not list) sorted. */
function orderedKeys(value: Record<string, unknown>, node: SchemaNode | undefined): string[] {
  const keys = Object.keys(value).filter((key) => value[key] !== undefined);
  const listed = Object.keys((node?.properties as SchemaNode | undefined) ?? {});
  const inSchema = listed.filter((key) => keys.includes(key));
  const others = keys.filter((key) => !listed.includes(key)).sort(compareCodeUnits);
  return [...inSchema, ...others];
}

function childNode(node: SchemaNode | undefined, key: string): SchemaNode | undefined {
  const properties = node?.properties as Record<string, SchemaNode> | undefined;
  if (properties && key in properties) {
    return properties[key];
  }
  const additional = node?.additionalProperties;
  return typeof additional === "object" && additional !== null
    ? (additional as SchemaNode)
    : undefined;
}

function writeValue(value: unknown, node: SchemaNode | undefined, depth: number): string {
  const indent = "  ".repeat(depth);
  const innerIndent = "  ".repeat(depth + 1);
  const described = nodeFor(value, node);
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return "[]";
    }
    const itemNode = described?.items as SchemaNode | undefined;
    const items = value.map((item) => innerIndent + writeValue(item, itemNode, depth + 1));
    return `[\n${items.join(",\n")}\n${indent}]`;
  }
  if (value !== null && typeof value === "object") {
    const objectValue = value as Record<string, unknown>;
    const keys = orderedKeys(objectValue, described);
    if (keys.length === 0) {
      return "{}";
    }
    const entries = keys.map(
      (key) =>
        `${innerIndent}${JSON.stringify(key)}: ${writeValue(objectValue[key], childNode(described, key), depth + 1)}`,
    );
    return `{\n${entries.join(",\n")}\n${indent}}`;
  }
  return JSON.stringify(value);
}

/**
 * The text of a `.dbts.json` file for a diagram of the current format version. Throws when the
 * diagram does not follow the schema, so a broken document is never saved.
 */
export function writeDiagramFile(diagram: Diagram): string {
  if (diagram.format_version !== currentFormatVersion) {
    throw new Error(
      `Only format version ${currentFormatVersion} can be written; this diagram has ${diagram.format_version}`,
    );
  }
  const problems = schemaProblems(diagram);
  if (problems.length > 0) {
    throw new Error(`The diagram does not follow the file format: ${problems.join("; ")}`);
  }
  return `${writeValue(diagram, schema, 0)}\n`;
}
