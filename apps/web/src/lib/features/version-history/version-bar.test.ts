// The HTML of the bar above a version's canvas (VH-03.1, VH-04.4), rendered without a browser.
import { render } from "svelte/server";
import { describe, expect, test } from "vitest";

import { LayoutState } from "#lib/state/layout-state.svelte.ts";
import type { VersionSummary } from "#lib/storage/version-storage.ts";

import { compareVersionAddress, restoreVersionAddress } from "./version-addresses.ts";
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
const layout = new LayoutState({ isRemembered: false });
const restoreAddress = restoreVersionAddress("/d/shop", version.id);
const compareAddress = compareVersionAddress("/d/shop", version.id);

describe("the bar of a version's page", () => {
  test("VH-03.1 it says the version's name and time, and Restore goes to the editor", () => {
    const { body } = render(VersionBar, {
      props: { version, restoreAddress, compareAddress, isFromNewerApp: false, layout },
    });
    expect(body).toContain(`Version Reviewed, tagged ${describeTaggedTime(version.taggedAt)}`);
    expect(body).toMatch(/<a[^>]*href="\/d\/shop\?restore=reviewed"/);
  });

  test("VH-03.1 Compare with current goes to the editor, for a newer app's version too", () => {
    for (const isFromNewerApp of [false, true]) {
      const { body } = render(VersionBar, {
        props: { version, restoreAddress, compareAddress, isFromNewerApp, layout },
      });
      expect(body).toContain('href="/d/shop?compare=reviewed"');
      expect(body).toContain("Compare with current");
    }
  });

  test("VH-04.4 a version of a newer app says so and its Restore is disabled", () => {
    const { body } = render(VersionBar, {
      props: { version, restoreAddress, compareAddress, isFromNewerApp: true, layout },
    });
    expect(body).toContain("This version was tagged by a newer app.");
    expect(body).toMatch(/<button[^>]*\bdisabled\b/);
    expect(body).not.toContain(restoreAddress);
  });

  test("VH-06.3 a shared diagram's version has no Restore, a newer app's neither", () => {
    for (const isFromNewerApp of [false, true]) {
      const { body } = render(VersionBar, {
        props: {
          version,
          restoreAddress: null,
          compareAddress: compareVersionAddress("/s/shop", version.id),
          isFromNewerApp,
          layout,
        },
      });
      expect(body).not.toContain("Restore");
      expect(body).toContain('href="/s/shop?compare=reviewed"');
      expect(body.includes("This version was tagged by a newer app.")).toBe(isFromNewerApp);
    }
  });
});
