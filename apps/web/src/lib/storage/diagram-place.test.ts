// Where diagrams are kept and the addresses of their pages (D22).
import { describe, expect, test, vi } from "vitest";

// SvelteKit's paths module is not in the unit test build; the addresses get a base path here.
vi.mock("$app/paths", () => ({
  resolve: (route: string, parameters: Record<string, string> = {}) =>
    `/base${route.replace(/\/?\[(?:\.\.\.)?(\w+)\]/g, (segment, name: string) => {
      const value = parameters[name] ?? "";
      return value !== "" && segment.startsWith("/") ? `/${value}` : value;
    })}`,
}));

import { createDiagramPlace, createPlaygroundPlace } from "./diagram-place.ts";

describe("diagram place", () => {
  test.each(["browser", "server"] as const)(
    "the %s's diagrams have the app's main pages",
    (kind) => {
      const place = createDiagramPlace(kind);

      expect(place.kind).toBe(kind);
      expect(place.listPath).toBe("/base/");
      expect(place.diagramPath("shop")).toBe("/base/d/shop");
      expect(place.versionPath("shop", "version-1")).toBe("/base/d/shop/versions/version-1");
      expect(place.docsPath("shop")).toBe("/base/d/shop/docs");
      expect(place.rememberedName("shop")).toBe("shop");
    },
  );

  test("PG-01.1 the playground keeps diagrams in the browser and has pages of its own", () => {
    const place = createPlaygroundPlace(async () => 3);

    expect(place.kind).toBe("browser");
    expect(place.listPath).toBe("/base/draw");
    expect(place.diagramPath("shop")).toBe("/base/draw/d/shop");
    expect(place.versionPath("shop", "version-1")).toBe("/base/draw/d/shop/versions/version-1");
    expect(place.docsPath("shop")).toBe("/base/draw/d/shop/docs");
    expect(place.rememberedName("shop")).not.toBe("shop");
  });

  test("PG-02.4 only the playground asks for a table cap", async () => {
    expect(await createPlaygroundPlace(async () => 3).readTableCap?.()).toBe(3);
    expect(createDiagramPlace("browser").readTableCap).toBeUndefined();
    expect(createDiagramPlace("server").readTableCap).toBeUndefined();
  });
});
