import { describe, expect, test } from "vitest";

import { asksForNewDiagram, newDiagramAddress } from "./new-diagram-link.ts";

describe("new diagram link", () => {
  test("NV-05.1 File > New goes to the diagram list with the New diagram dialog asked for", () => {
    const address = newDiagramAddress("/dbtablesketch/app/");

    expect(address).toBe("/dbtablesketch/app/?new");
    expect(asksForNewDiagram(new URL(address, "https://example.org"))).toBe(true);
  });

  test("NV-05.1 the diagram list without the parameter does not open the dialog", () => {
    expect(asksForNewDiagram(new URL("https://example.org/app/"))).toBe(false);
    expect(asksForNewDiagram(new URL("https://example.org/app/?driver=mysql"))).toBe(false);
    expect(asksForNewDiagram(new URL("https://example.org/app/?new="))).toBe(true);
  });
});
