// The HTML of the bar above a version's canvas (VH-03.1, VH-04.4), rendered without a browser.
import { render } from "svelte/server";
import { describe, expect, test } from "vitest";

import type { VersionSummary } from "#lib/storage/version-storage.ts";

import { restoreVersionAddress } from "./version-addresses.ts";
import VersionBar from "./version-bar.svelte";
import { describeTaggedTime } from "./version-time.ts";

const version: VersionSummary = {
  id: "reviewed",
  name: "Reviewed",
  note: "After the review",
  taggedAt: "2026-12-23T13:01:00.000Z",
  revision: 7,
  author: "Amina Rahman",
};
const restoreAddress = restoreVersionAddress("/d/shop", version.id);

describe("the bar of a version's page", () => {
  test("VH-03.1 it says the version's name and time, and Restore goes to the editor", () => {
    const { body } = render(VersionBar, {
      props: { version, restoreAddress, isFromNewerApp: false },
    });
    expect(body).toContain(`Version Reviewed, tagged ${describeTaggedTime(version.taggedAt)}`);
    expect(body).toMatch(/<a[^>]*href="\/d\/shop\?restore=reviewed"/);
    // Comparing versions is not built, so it is not offered.
    expect(body).not.toContain("Compare");
  });

  test("VH-04.4 a version of a newer app says so and its Restore is disabled", () => {
    const { body } = render(VersionBar, {
      props: { version, restoreAddress, isFromNewerApp: true },
    });
    expect(body).toContain("This version was tagged by a newer app.");
    expect(body).toMatch(/<button[^>]*\bdisabled\b/);
    expect(body).not.toContain("href=");
  });
});
