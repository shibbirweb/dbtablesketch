// The temporary TypeScript core in the same thread, through messages only: the conformance suite
// (fast, for development) and the core's own rules that the suite does not pin down.
import { describe, expect, test } from "vitest";

import {
  conformanceChecks,
  encodeDocument,
  blogDiagram,
  inProcessTransport,
  runConformance,
} from "@dbtablesketch/core-protocol/conformance";

import { CoreClient, CoreRequestError } from "../core-client";
import { createTypescriptCore } from "./index";

const fixedClock = () => new Date("2026-11-30T12:00:00.000Z");

function startInProcessCore(): CoreClient {
  return new CoreClient(
    inProcessTransport(createTypescriptCore({ appVersion: "9.9.9", now: fixedClock })),
  );
}

describe("TypeScript core, in process", () => {
  test("passes every conformance check it reports capabilities for", async () => {
    const results = await runConformance(() => inProcessTransport(createTypescriptCore()));
    expect(results.filter((result) => result.status === "failed")).toEqual([]);
    expect(results).toHaveLength(conformanceChecks.length);
  });

  test("a change stamps meta with the app version and the clock", async () => {
    const client = startInProcessCore();
    await client.request("open", { bytes: encodeDocument(blogDiagram()) });
    await client.request("apply", {
      label: "Rename",
      merge_key: null,
      ops: [{ op: "table.update", id: "t-users", set: { name: "accounts" } }],
    });
    const { bytes } = await client.request("serialize", { format: "dbtablesketch" });
    const saved = JSON.parse(new TextDecoder().decode(bytes));
    expect(saved.meta).toEqual({
      created_at: "2026-11-29T10:00:00Z",
      updated_at: "2026-11-30T12:00:00.000Z",
      app_version: "9.9.9",
    });
    client.close();
  });

  test("new gives a UUIDv7 document id and SQLite's integer as the default column type", async () => {
    const client = startInProcessCore();
    const { document_id: documentId } = await client.request("new", {
      name: "Notes",
      dialect: "sqlite",
    });
    expect(documentId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    const { bytes } = await client.request("serialize", { format: "dbtablesketch" });
    expect(JSON.parse(new TextDecoder().decode(bytes)).settings.default_column_type.name).toBe(
      "integer",
    );
    client.close();
  });

  test("a failing operation reports its position in the batch", async () => {
    const client = startInProcessCore();
    await client.request("open", { bytes: encodeDocument(blogDiagram()) });
    const failure = await client
      .request("apply", {
        label: "Two edits",
        merge_key: null,
        ops: [
          { op: "table.update", id: "t-users", set: { name: "accounts" } },
          { op: "column.delete", id: "c-missing" },
        ],
      })
      .catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(CoreRequestError);
    expect((failure as CoreRequestError).code).toBe("not_found");
    expect((failure as CoreRequestError).details).toMatchObject({ id: "c-missing", op_index: 1 });
    client.close();
  });

  test("DM-08.3 diagram.update refuses a name that is empty after trimming spaces and keeps the name", async () => {
    const client = startInProcessCore();
    await client.request("open", { bytes: encodeDocument(blogDiagram()) });
    for (const blankName of ["", "   ", "\t\n "]) {
      const failure = await client
        .request("apply", {
          label: "Rename",
          merge_key: null,
          ops: [{ op: "diagram.update", set: { name: blankName } }],
        })
        .catch((error: unknown) => error);
      expect(failure).toBeInstanceOf(CoreRequestError);
      expect((failure as CoreRequestError).code).toBe("invalid_op");
      expect((failure as CoreRequestError).details).toMatchObject({ field: "name" });
    }
    const { bytes } = await client.request("serialize", { format: "dbtablesketch" });
    expect(JSON.parse(new TextDecoder().decode(bytes)).name).toBe(blogDiagram().name);
    await client.request("apply", {
      label: "Rename",
      merge_key: null,
      ops: [{ op: "diagram.update", set: { name: "  Shop  " } }],
    });
    const renamed = await client.request("serialize", { format: "dbtablesketch" });
    expect(JSON.parse(new TextDecoder().decode(renamed.bytes)).name).toBe("  Shop  ");
    client.close();
  });

  test("DB-14.2 dialect.change is a capability; a pair with no conversion is refused", async () => {
    const client = startInProcessCore();
    await client.request("open", { bytes: encodeDocument(blogDiagram()) });
    const { capabilities } = await client.request("hello", { client_version: "test" });
    expect(capabilities).toContain("op:dialect.change");
    const failure = await client
      .request("apply", {
        label: "Change dialect",
        merge_key: null,
        ops: [{ op: "dialect.change", dialect: "sqlserver" }],
      })
      .catch((error: unknown) => error);
    expect((failure as CoreRequestError).code).toBe("unsupported");
    expect((failure as CoreRequestError).details).toMatchObject({
      from: "postgresql",
      to: "sqlserver",
      op_index: 0,
    });
    client.close();
  });

  test("deleting a column drops its sample data values and keeps undo exact", async () => {
    const client = startInProcessCore();
    const diagram = blogDiagram();
    diagram.schema.tables[0]!.records = {
      columns: ["c-users-id", "c-users-email"],
      rows: [[1, "a@example.com"]],
    };
    await client.request("open", { bytes: encodeDocument(diagram) });
    await client.request("apply", {
      label: "Delete column",
      merge_key: null,
      ops: [{ op: "column.delete", id: "c-users-email" }],
    });
    const read = async () =>
      JSON.parse(
        new TextDecoder().decode(
          (await client.request("serialize", { format: "dbtablesketch" })).bytes,
        ),
      );
    expect((await read()).schema.tables[0].records).toEqual({
      columns: ["c-users-id"],
      rows: [[1]],
    });
    await client.request("undo", {});
    expect((await read()).schema.tables[0].records).toEqual(diagram.schema.tables[0]!.records);
    client.close();
  });
});
