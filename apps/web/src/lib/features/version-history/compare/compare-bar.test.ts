// The HTML of compare mode's bar (VH-05.2), rendered without a browser.
import { render } from "svelte/server";
import { describe, expect, test } from "vitest";

import CompareBar from "./compare-bar.svelte";

const doNothing = () => {};
const baseProps = {
  baseName: "Reviewed",
  otherName: "the current diagram",
  choices: [
    { key: "current", label: "Current diagram" },
    { key: "version:reviewed", label: "Reviewed, tagged Dec 24, 2026, 4:01 AM" },
  ],
  chosen: {
    base: { kind: "version" as const, versionId: "reviewed" },
    other: { kind: "current" as const },
  },
  onChoose: doNothing,
  isComparing: false,
  counts: { added: 3, changed: 2, removed: 1 },
  currentChange: null,
  view: "canvas" as const,
  onView: doNothing,
  isUnchangedShown: false,
  onShowUnchanged: doNothing,
  onPrevious: doNothing,
  onNext: doNothing,
  onExit: doNothing,
};

/** The bar's text: what follows each tag or comment. */
function textOf(props: Parameters<typeof render<typeof CompareBar>>[1]["props"]): string {
  return render(CompareBar, { props })
    .body.split("<")
    .map((part) => part.slice(part.indexOf(">") + 1))
    .join("")
    .replace(/\s+/g, " ");
}

describe("the bar of compare mode", () => {
  test("VH-05.2 it says what is compared and the counts, each beside its sign", () => {
    expect(textOf(baseProps)).toContain("Reviewed compared with the current diagram");
    expect(textOf(baseProps)).toContain("3 added, 2 changed, 1 removed");
    const { body } = render(CompareBar, { props: baseProps });
    expect([...body.matchAll(/data-legend-sign="(.)"/g)].map((match) => match[1])).toEqual([
      "+",
      "~",
      "\u2212",
    ]);
    expect(body).not.toMatch(/<button[^>]*\sdisabled(=""|[\s>])/);
  });

  test("VH-08.2 each side has a selector with every choice and its own chosen, and Swap between them", () => {
    const { body } = render(CompareBar, { props: baseProps });
    const selectors = body.split("<select").slice(1);
    expect(selectors).toHaveLength(2);
    expect(selectors[0]).toContain('aria-label="Older side"');
    expect(selectors[1]).toContain('aria-label="Newer side"');
    const chosenKeys = selectors.map(
      (selector) => /value="([^"]*)"[^>]*\sselected/.exec(selector)?.[1],
    );
    expect(chosenKeys).toEqual(["version:reviewed", "current"]);
    for (const selector of selectors) {
      expect(selector).toContain("Current diagram");
      expect(selector).toContain("Reviewed, tagged Dec 24, 2026, 4:01 AM");
    }
    expect(selectors[0]).toContain('aria-label="Swap sides"');
  });

  test("VH-05.3 a step is said as a status, with its place among the changes", () => {
    const { body } = render(CompareBar, {
      props: { ...baseProps, currentChange: { index: 1, text: "Table orders, removed" } },
    });
    expect(body).toContain('role="status"');
    expect(
      textOf({ ...baseProps, currentChange: { index: 1, text: "Table orders, removed" } }),
    ).toContain("2 of 6: Table orders, removed");
  });

  test("VH-05.2 two equal versions say so and have nothing to step through", () => {
    const props = { ...baseProps, counts: { added: 0, changed: 0, removed: 0 } };
    expect(textOf(props)).toContain("No differences");
    expect(
      render(CompareBar, { props }).body.match(/<button[^>]*\sdisabled(=""|[\s>])/g),
    ).toHaveLength(2);
  });

  test("VH-05.2 it says that it is comparing until there is an answer", () => {
    expect(textOf({ ...baseProps, counts: null, isComparing: true })).toContain("Comparing...");
    expect(textOf({ ...baseProps, counts: null })).not.toContain("Comparing...");
  });

  test("VH-08.1 Canvas and List say which is shown, and Show unchanged is there for the list only", () => {
    const pressedView = (view: "canvas" | "list") =>
      render(CompareBar, { props: { ...baseProps, view } })
        .body.split("<button")
        .filter((part) => part.includes('aria-pressed="true"'))
        .map((part) => ["Canvas", "List"].filter((viewName) => part.includes(viewName)).join());
    expect(pressedView("canvas")).toEqual(["Canvas"]);
    expect(pressedView("list")).toEqual(["List"]);
    expect(textOf(baseProps)).not.toContain("Show unchanged");
    expect(textOf({ ...baseProps, view: "list" })).toContain("Show unchanged");
  });
});
