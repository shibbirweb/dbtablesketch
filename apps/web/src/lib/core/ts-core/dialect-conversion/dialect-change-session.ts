// What the `dialect.change` tests share: a diagram with given column types, a TypeScript core with
// it open, and the switch with its report.
import type { Column, ColumnType, Diagram, Dialect } from "@dbtablesketch/core-protocol";
import {
  blogDiagram,
  decodeDocument,
  encodeDocument,
  inProcessTransport,
} from "@dbtablesketch/core-protocol/conformance";

import { CoreClient } from "../../core-client";
import { createTypescriptCore } from "../index";

export const fixedClock = () => new Date("2026-12-04T12:00:00.000Z");

export const named = (
  name: string,
  params: (number | string)[] = [],
  arrayDims = 0,
): ColumnType => ({
  name,
  params,
  array_dims: arrayDims,
});

/** A diagram with one `things` table whose columns have the given types. */
export function diagramWithTypes(dialect: Dialect, types: ColumnType[]): Diagram {
  const diagram = blogDiagram();
  diagram.dialect = dialect;
  const template = diagram.schema.tables[0]!.columns[1]!;
  diagram.schema.tables[0]!.columns = types.map((type, position) => ({
    ...structuredClone(template),
    id: `c-${position}`,
    name: `column_${position}`,
    type,
    unique: false,
  }));
  diagram.schema.relationships = [];
  diagram.schema.tables[1]!.columns[1]!.type = named("bigint");
  return diagram;
}

export async function openCore(diagram: Diagram): Promise<CoreClient> {
  const client = new CoreClient(
    inProcessTransport(createTypescriptCore({ appVersion: "9.9.9", now: fixedClock })),
  );
  await client.request("open", { bytes: encodeDocument(diagram) });
  return client;
}

export async function documentOf(client: CoreClient): Promise<Diagram> {
  return decodeDocument((await client.request("serialize", { format: "dbtablesketch" })).bytes);
}

export async function changeDialect(client: CoreClient, dialect: Dialect) {
  return client.request("apply", {
    label: "Change dialect",
    merge_key: null,
    ops: [{ op: "dialect.change", dialect }],
  });
}

export const usersColumns = (document: Diagram): Column[] => document.schema.tables[0]!.columns;

/** Converts one list of types and gives back the new types in the same order. */
export async function convertTypes(from: Dialect, to: Dialect, types: ColumnType[]) {
  const client = await openCore(diagramWithTypes(from, types));
  const applied = await changeDialect(client, to);
  const document = await documentOf(client);
  client.close();
  return { types: usersColumns(document).map((column) => column.type), applied, document };
}

/** The report's old and new type of each column, in column order. */
export const reportedTypes = (applied: Awaited<ReturnType<typeof changeDialect>>) =>
  applied.dialect_change?.columns_without_exact_match.map((column) => [
    column.old_type,
    column.new_type,
  ]);
