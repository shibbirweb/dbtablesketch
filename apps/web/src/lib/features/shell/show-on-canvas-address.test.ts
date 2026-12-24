import { describe, expect, test } from "vitest";

import { showOnCanvasAddress, takeShownOnCanvas } from "./show-on-canvas-address.ts";

const origin = "https://example.test";

describe("the address of Show on canvas", () => {
  test("DC-07.3 names the table, which the editor takes off the address", () => {
    const address = new URL(showOnCanvasAddress("/app/d/shop", "table&1"), origin);
    expect(address.pathname).toBe("/app/d/shop");
    const taken = takeShownOnCanvas(address.href);
    expect(taken?.shown).toEqual({ tableId: "table&1", columnId: null });
    expect(taken?.address.href).toBe(`${origin}/app/d/shop`);
  });

  test("CO-16.2 names the column too, and leaves the rest of the address", () => {
    const address = new URL(showOnCanvasAddress("/d/shop", "orders", "user_id"), origin);
    address.searchParams.set("driver", "mysql");
    const taken = takeShownOnCanvas(address.href);
    expect(taken?.shown).toEqual({ tableId: "orders", columnId: "user_id" });
    expect(taken?.address.search).toBe("?driver=mysql");
  });

  test("asks for nothing without a table", () => {
    expect(takeShownOnCanvas(`${origin}/d/shop?column=user_id`)).toBeNull();
  });
});
