import { describe, expect, test } from "vitest";

import {
  diagramToReopen,
  forgetLastDiagram,
  lastDiagramId,
  rememberLastDiagram,
} from "./last-diagram.ts";

function fakeStorage() {
  const entries = new Map<string, string>();
  return {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, value);
    },
    removeItem: (key: string) => {
      entries.delete(key);
    },
  };
}

const brokenStorage = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
  removeItem: () => {
    throw new Error("blocked");
  },
};

describe("last diagram", () => {
  test("PG-08.9 the remembered diagram is reopened while it is still saved", () => {
    const storage = fakeStorage();
    rememberLastDiagram("orders", storage);
    expect(diagramToReopen(["blog", "orders"], storage)).toBe("orders");
    expect(lastDiagramId(storage)).toBe("orders");
  });

  test("PG-08.9 a diagram that no longer exists is forgotten", () => {
    const storage = fakeStorage();
    rememberLastDiagram("orders", storage);
    expect(diagramToReopen(["blog"], storage)).toBeNull();
    expect(lastDiagramId(storage)).toBeNull();
  });

  test("PG-08.9 nothing is remembered on a first visit", () => {
    expect(diagramToReopen(["blog"], fakeStorage())).toBeNull();
  });

  test("storage errors are ignored", () => {
    expect(() => rememberLastDiagram("orders", brokenStorage)).not.toThrow();
    expect(() => forgetLastDiagram(brokenStorage)).not.toThrow();
    expect(lastDiagramId(brokenStorage)).toBeNull();
    expect(diagramToReopen(["orders"], brokenStorage)).toBeNull();
  });
});
