// Where diagrams are kept and the addresses of their pages (D22).
import { describe, expect, test, vi } from "vitest";

// SvelteKit's paths module is not in the unit test build; the addresses get a base path here.
vi.mock("$app/paths", () => ({
  resolve: (route: string, parameters: Record<string, string> = {}) =>
    `/base${route.replace(/\[(\w+)\]/g, (_, name: string) => parameters[name] ?? "")}`,
}));

import { createDiagramPlace } from "./diagram-place.ts";

describe("diagram place", () => {
  test.each(["browser", "server"] as const)(
    "the %s's diagrams have the app's main pages",
    (kind) => {
      const place = createDiagramPlace(kind);

      expect(place.kind).toBe(kind);
      expect(place.listPath).toBe("/base/");
      expect(place.diagramPath("shop")).toBe("/base/d/shop");
      expect(place.versionPath("shop", "version-1")).toBe("/base/d/shop/versions/version-1");
    },
  );
});
