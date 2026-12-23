// The HTML of the History tab (VH-02.1, VH-02.4), rendered without a browser; the keys pressed in
// a browser are in tests/e2e/version-history-preview.spec.ts.
import { render } from "svelte/server";
import { describe, expect, test } from "vitest";

import type { VersionSummary } from "#lib/storage/version-storage.ts";

import HistoryPanel from "./history-panel.svelte";
import { describeTaggedTime } from "./version-time.ts";

const versions: VersionSummary[] = [
  {
    id: "second",
    name: "Reviewed",
    note: "After the review",
    taggedAt: "2026-12-23T13:01:00.000Z",
    revision: 7,
    author: "Amina Rahman",
  },
  {
    id: "first",
    name: "First draft",
    note: "",
    taggedAt: "2026-12-20T09:30:00.000Z",
    revision: null,
    author: null,
  },
];

const doNothing = () => {};

/** The opening tag of the element with an id. */
function openingTag(html: string, id: string): string {
  return new RegExp(`<[a-z]+[^>]*\\bid="${id}"[^>]*>`).exec(html)?.[0] ?? "";
}

describe("the History tab", () => {
  test("VH-02.1 lists the versions in the order given with name, note, time and author", () => {
    const { body } = render(HistoryPanel, { props: { versions, onTag: doNothing } });
    expect(body.indexOf("Reviewed")).toBeLessThan(body.indexOf("First draft"));
    expect(body.match(/data-version-row=/g)).toHaveLength(2);
    expect(body).toContain("After the review");
    expect(body).toContain('datetime="2026-12-23T13:01:00.000Z"');
    expect(body).toContain(describeTaggedTime("2026-12-23T13:01:00.000Z"));
    expect(body).toContain("Amina Rahman");
    // Only what a version has: one note and one author for two versions.
    expect(body.match(/data-version-note/g)).toHaveLength(1);
    expect(body.match(/data-version-author/g)).toHaveLength(1);
    expect(body).toContain("Tag a version");
  });

  test("VH-02.1 without versions it says so and offers Tag a version only when it can run", () => {
    const withTag = render(HistoryPanel, { props: { onTag: doNothing } }).body;
    expect(withTag).toContain("No versions yet.");
    expect(withTag).toContain("Tag a version");
    const withoutTag = render(HistoryPanel, { props: {} }).body;
    expect(withoutTag).toContain("No versions yet.");
    expect(withoutTag).not.toContain("<button");
  });

  test("VH-02.1 while loading or after a failure it does not say there are no versions", () => {
    const loading = render(HistoryPanel, { props: { isLoading: true } }).body;
    expect(loading).toContain("Loading versions...");
    expect(loading).not.toContain("No versions yet.");
    const failed = render(HistoryPanel, { props: { problem: "The server did not answer" } }).body;
    expect(failed).toContain("The server did not answer");
    expect(failed).not.toContain("No versions yet.");
  });

  test("a read-only diagram still lists its versions, with Tag a version disabled and the reason", () => {
    const readOnlyReason = "Open in another tab";
    for (const shownVersions of [versions, []]) {
      const { body } = render(HistoryPanel, {
        props: { versions: shownVersions, readOnlyReason, onTag: doNothing },
      });
      expect(body).toContain(readOnlyReason);
      expect(body).toMatch(/<button[^>]* disabled[ =>](?:(?!<\/button>).)*Tag a version/s);
    }
    const editable = render(HistoryPanel, { props: { versions, onTag: doNothing } }).body;
    expect(editable).not.toContain("data-history-read-only");
    expect(editable).not.toMatch(/<button[^>]* disabled[ =>]/);
  });

  test("VH-02.4 the list is one Tab stop and each row is named by its name and date", () => {
    const { body } = render(HistoryPanel, { props: { versions } });
    const newestRow = openingTag(body, "version-row-second");
    expect(newestRow).toContain('tabindex="0"');
    const newestTime = describeTaggedTime("2026-12-23T13:01:00.000Z");
    // The row's name is its one sentence; its visible texts are hidden from screen readers.
    expect(newestRow).not.toContain("aria-label");
    expect(newestRow).toContain('aria-describedby="version-note-second version-author-second"');
    expect(body).toContain(`<span class="sr-only">Reviewed, tagged ${newestTime}</span>`);
    expect(openingTag(body, "version-row-first")).toContain('tabindex="-1"');
    // No other button of the list, such as a version's menu, is a Tab stop.
    const buttons = body.match(/<button[^>]*>/g) ?? [];
    expect(buttons).toHaveLength(4);
    expect(buttons.filter((button) => !button.includes('tabindex="-1"'))).toEqual([newestRow]);
  });
});
