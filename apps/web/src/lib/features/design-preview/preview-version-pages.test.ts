// The design preview's version pages (D6 of the version history plan): each shipped version opens
// the sample as it ships.
import { describe, expect, test } from "vitest";

import { loadPreviewVersion, shippedPreviewVersions } from "./preview-version-pages.ts";
import { previewSampleFor } from "./preview-samples.ts";

const onlineShop = { id: "online-shop", name: "Online shop" };
const now = "2026-12-23T12:00:00.000Z";

describe("the design preview's version pages", () => {
  test("VH-03.1 a shipped version loads the sample's document", () => {
    const { reviewed } = shippedPreviewVersions(now);
    const { summary, bytes } = loadPreviewVersion(onlineShop, reviewed.id, now);
    expect(summary).toEqual(reviewed);
    const document = JSON.parse(new TextDecoder().decode(bytes));
    expect(document).toMatchObject({ id: "online-shop", name: "Online shop" });
    expect(document.schema.tables).toHaveLength(previewSampleFor("online-shop").tables.length);
  });

  test("VH-03.3 any other version is not found", () => {
    expect(() => loadPreviewVersion(onlineShop, "no-such-version", now)).toThrow(
      expect.objectContaining({ problem: "not_found" }),
    );
  });
});
