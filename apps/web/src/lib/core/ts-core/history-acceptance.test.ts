// Undo and redo for every change kind (SE-04.1), through messages only: a move, an edit, an added
// table or column, a delete, a paste and an import are each one history entry that undo reverses
// and redo repeats exactly. The editor's side is in apps/web/tests/e2e/selection-undo-redo.spec.ts.
import type { Diagram, Operation } from "@dbtablesketch/core-protocol";
import {
  blogDiagram,
  encodeDocument,
  inProcessTransport,
  sameJson,
  withoutMeta,
} from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { CoreClient } from "../core-client";
import { createTypescriptCore } from "./index";

type HistoryStatus = { undo_label: string | null; redo_label: string | null };

async function openedCore() {
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  await client.request("open", { bytes: encodeDocument(blogDiagram()) });
  const statuses: HistoryStatus[] = [];
  client.on("history", (status) => statuses.push(status));
  return { client, statuses };
}

async function documentOf(client: CoreClient): Promise<Diagram> {
  const { bytes } = await client.request("serialize", {
    format: "dbtablesketch",
    mark_saved: false,
  });
  return JSON.parse(new TextDecoder().decode(bytes)) as Diagram;
}

function apply(client: CoreClient, label: string, ops: Operation[]) {
  return client.request("apply", { label, merge_key: null, ops });
}

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

/** One change kind: its label and how it is made. */
type ChangeKind = {
  kind: string;
  label: string;
  make: (client: CoreClient) => Promise<unknown>;
};

const changeKinds: ChangeKind[] = [
  {
    kind: "a move",
    label: "Table users moved",
    make: (client) =>
      apply(client, "Table users moved", [
        { op: "layout.move", moves: [{ id: "t-users", x: 480, y: 320 }] },
      ]),
  },
  {
    kind: "a table rename",
    label: "Table users renamed",
    make: (client) =>
      apply(client, "Table users renamed", [
        { op: "table.update", id: "t-users", set: { name: "people" } },
      ]),
  },
  {
    kind: "a column edit",
    label: "Column email edited",
    make: (client) =>
      apply(client, "Column email edited", [
        { op: "column.update", id: "c-users-email", set: { name: "mail", nullable: true } },
      ]),
  },
  {
    kind: "an added table",
    label: "Table orders added",
    make: (client) =>
      apply(client, "Table orders added", [
        {
          op: "table.add",
          table: { id: "t-orders", name: "orders", columns: [{ id: "c-orders-id", name: "id" }] },
          position: { x: 700, y: 40 },
        },
      ]),
  },
  {
    kind: "an added column",
    label: "Column name added",
    make: (client) =>
      apply(client, "Column name added", [
        { op: "column.add", table_id: "t-users", column: { id: "c-users-name", name: "name" } },
      ]),
  },
  {
    kind: "a delete",
    label: "Table posts deleted",
    make: (client) =>
      apply(client, "Table posts deleted", [{ op: "objects.delete", ids: ["t-posts"] }]),
  },
  {
    kind: "a paste",
    label: "Table users pasted",
    make: async (client) => {
      const { json } = await client.request("clipboard.copy", { ids: ["t-users"] });
      await apply(client, "Table users pasted", [
        { op: "objects.paste", json, position: { x: 900, y: 500 } },
      ]);
    },
  },
  {
    kind: "an import",
    label: "Import",
    make: async (client) => {
      const parsed = await client.request("import.parse", {
        bytes: bytesOf("CREATE TABLE customers (id int PRIMARY KEY, name varchar(80));"),
      });
      await client.request("import.apply", {
        import_id: parsed.import_id,
        on_conflict: "override",
      });
    },
  },
];

describe("undo and redo in the core", () => {
  test("SE-04.1 every change kind is one history entry that undo reverses and redo repeats exactly", async () => {
    for (const { kind, label, make } of changeKinds) {
      const { client, statuses } = await openedCore();
      const before = withoutMeta(await documentOf(client));

      await make(client);
      const after = withoutMeta(await documentOf(client));
      expect(sameJson(after, before), `${kind} changes the document`).toBe(false);
      expect(statuses.at(-1)?.undo_label, `${kind} is one entry named ${label}`).toBe(label);

      await client.request("undo", {});
      expect(sameJson(withoutMeta(await documentOf(client)), before), `${kind} undone`).toBe(true);
      expect(statuses.at(-1)?.redo_label, `${kind} can be redone`).toBe(label);
      expect(statuses.at(-1)?.undo_label, `${kind} was the only entry`).toBeNull();

      await client.request("redo", {});
      expect(sameJson(withoutMeta(await documentOf(client)), after), `${kind} redone`).toBe(true);
      expect(statuses.at(-1)?.undo_label).toBe(label);
      client.close();
    }
  });

  test("SE-04.1 undo and redo walk back and forth through several changes in order", async () => {
    const { client, statuses } = await openedCore();
    const documents = [withoutMeta(await documentOf(client))];
    for (const { make } of [changeKinds[0]!, changeKinds[1]!, changeKinds[3]!]) {
      await make(client);
      documents.push(withoutMeta(await documentOf(client)));
    }

    for (let step = documents.length - 2; step >= 0; step--) {
      await client.request("undo", {});
      expect(sameJson(withoutMeta(await documentOf(client)), documents[step])).toBe(true);
    }
    expect(statuses.at(-1)?.undo_label).toBeNull();

    for (let step = 1; step < documents.length; step++) {
      await client.request("redo", {});
      expect(sameJson(withoutMeta(await documentOf(client)), documents[step])).toBe(true);
    }
    expect(statuses.at(-1)?.redo_label).toBeNull();
    client.close();
  });
});
