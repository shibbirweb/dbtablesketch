// Reset all positions in the core (`layout.auto`, CV-05.2, TB-14.1): the design preview's online
// shop sample, opened as the real editor opens it (the pixel comparison's fixture), is laid out
// exactly as the preview lays its own sample out, through messages only. The canvas side of the
// same criteria is in apps/web/tests/e2e/canvas-behavior.spec.ts.
import type { Diagram, Operation } from "@dbtablesketch/core-protocol";
import { encodeDocument, inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { describe, expect, test } from "vitest";

import { tidyLayout } from "#lib/features/canvas-ui/auto-layout.ts";
import { tableHeight } from "#lib/features/design-preview/canvas/table-geometry.ts";
import {
  sampleGroups,
  sampleNotes,
  sampleRelationships,
  sampleTables,
} from "#lib/features/design-preview/sample-schema.ts";

import { buildPreviewFixture } from "../../../../tests/design-parity/preview-fixtures.ts";
import { CoreClient, CoreRequestError } from "../core-client";
import { createTypescriptCore } from "./index";

const snapStep = 12;
const label = "All positions reset";

async function openedCore(diagram: Diagram): Promise<CoreClient> {
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  await client.request("open", { bytes: encodeDocument(diagram) });
  return client;
}

async function documentOf(client: CoreClient): Promise<Diagram> {
  const { bytes } = await client.request("serialize", {
    format: "dbtablesketch",
    mark_saved: false,
  });
  return JSON.parse(new TextDecoder().decode(bytes)) as Diagram;
}

function apply(client: CoreClient, ops: Operation[]) {
  return client.request("apply", { label: "Test", merge_key: null, ops });
}

/** Every table's and note's place, by id. */
function placesOf(diagram: Diagram): Record<string, { x: number; y: number }> {
  const places: Record<string, { x: number; y: number }> = {};
  for (const [id, entry] of [
    ...Object.entries(diagram.layout.tables),
    ...Object.entries(diagram.layout.notes),
  ]) {
    places[id] = { x: entry.x, y: entry.y };
  }
  return places;
}

/** The preview's own Reset all positions on its sample, as its dialog runs it. */
function previewPlaces(snap: (position: number) => number) {
  const tables = sampleTables();
  const layout = tidyLayout({
    tables,
    relationships: sampleRelationships(),
    groups: sampleGroups(),
    notes: sampleNotes(),
    tableHeight: (table) => tableHeight(table, false),
    snap,
  });
  const places: Record<string, { x: number; y: number }> = {};
  for (const [id, position] of [...layout.tablePositions, ...layout.notePositions]) {
    places[id] = { x: Math.round(position.x), y: Math.round(position.y) };
  }
  return places;
}

describe("Reset all positions in the core", () => {
  test("CV-05.2 the online shop is laid out exactly as the design preview lays out its sample, every line on its automatic route", async () => {
    const fixture = buildPreviewFixture("online-shop");
    // The sample has hand-shaped lines; bend one more so both shapes are reset.
    const bentLineId = "orders.user_id->users.id";
    const client = await openedCore(fixture);
    await apply(client, [{ op: "layout.bend", id: bentLineId, bend: { dx: 0, dy: 40 } }]);
    const before = await documentOf(client);
    expect(
      Object.values(before.layout.relationships).filter((entry) => entry.route).length,
    ).toBeGreaterThan(0);

    await client.request("layout.auto", { scope: "all", label, snap_step: snapStep });
    const after = await documentOf(client);
    expect(placesOf(after)).toEqual(
      previewPlaces((position) => Math.round(position / snapStep) * snapStep),
    );
    for (const place of Object.values(placesOf(after))) {
      expect(Math.abs(place.x % snapStep)).toBe(0);
      expect(Math.abs(place.y % snapStep)).toBe(0);
    }
    for (const entry of Object.values(after.layout.relationships)) {
      expect(entry.bend).toBeUndefined();
      expect(entry.route).toBeUndefined();
    }
    // Sizes, collapsed states and everything outside the layout stay as they were.
    for (const [tableId, entry] of Object.entries(after.layout.tables)) {
      expect({ ...entry, x: 0, y: 0 }).toEqual({ ...before.layout.tables[tableId], x: 0, y: 0 });
    }
    expect(after.schema).toEqual(before.schema);
  });

  test("CV-05.2 with snapping off every position is a whole unit, as the preview rounds it", async () => {
    const client = await openedCore(buildPreviewFixture("online-shop"));
    await client.request("layout.auto", { scope: "all", label });
    expect(placesOf(await documentOf(client))).toEqual(previewPlaces((position) => position));
  });

  test("TB-14.1 Reset all positions leaves a locked table where it is and lays the others out as the preview does", async () => {
    const fixture = buildPreviewFixture("online-shop");
    const client = await openedCore(fixture);
    await apply(client, [{ op: "layout.lock", ids: ["users", "orders"], locked: true }]);
    const before = placesOf(await documentOf(client));

    await client.request("layout.auto", { scope: "all", label, snap_step: snapStep });
    const after = placesOf(await documentOf(client));
    const expected = previewPlaces((position) => Math.round(position / snapStep) * snapStep);
    expect(after.users).toEqual(before.users);
    expect(after.orders).toEqual(before.orders);
    for (const [id, place] of Object.entries(after)) {
      if (id !== "users" && id !== "orders") {
        expect(place, id).toEqual(expected[id]);
      }
    }
  });

  test("CV-05.2 the reset is one undo step named by the request, and redo lays it out again", async () => {
    const client = await openedCore(buildPreviewFixture("online-shop"));
    const before = await documentOf(client);
    const history: { undo_label: string | null }[] = [];
    client.on("history", (status) => history.push(status));

    await client.request("layout.auto", { scope: "all", label, snap_step: snapStep });
    const laidOut = await documentOf(client);
    expect(history.at(-1)?.undo_label).toBe(label);
    await client.request("undo", {});
    const undone = await documentOf(client);
    expect(undone.layout).toEqual(before.layout);
    await client.request("redo", {});
    expect((await documentOf(client)).layout).toEqual(laidOut.layout);
  });

  test("CV-05.2 a diagram without tables changes nothing, and a read-only one or a scope of ids is refused", async () => {
    const empty = buildPreviewFixture("online-shop");
    empty.schema.tables = [];
    empty.schema.relationships = [];
    empty.schema.groups = [];
    empty.schema.notes = [];
    empty.layout = { tables: {}, groups: {}, notes: {}, relationships: {} };
    const client = await openedCore(empty);
    const { revision } = await client.request("layout.auto", { scope: "all", label });
    expect(revision).toBe(0);

    const shop = await openedCore(buildPreviewFixture("online-shop"));
    await expect(
      shop.request("layout.auto", { scope: { ids: ["users"] }, label }),
    ).rejects.toBeInstanceOf(CoreRequestError);

    const newer = buildPreviewFixture("online-shop");
    newer.format_version = 99;
    const readOnly = await openedCore(newer);
    await expect(readOnly.request("layout.auto", { scope: "all", label })).rejects.toMatchObject({
      code: "unsupported",
    });
  });
});
