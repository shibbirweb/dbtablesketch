import { describe, expect, test } from "vitest";

import {
  diagramToReopen,
  forgetLastDiagram,
  lastDiagramId,
  rememberLastDiagram,
} from "./last-diagram.ts";

const mainPlace = { rememberedName: (name: string) => name };
const playgroundPlace = { rememberedName: (name: string) => `playground.${name}` };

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
    rememberLastDiagram("orders", mainPlace, storage);
    expect(diagramToReopen(["blog", "orders"], mainPlace, storage)).toBe("orders");
    expect(lastDiagramId(mainPlace, storage)).toBe("orders");
  });

  test("PG-08.9 a diagram that no longer exists is forgotten", () => {
    const storage = fakeStorage();
    rememberLastDiagram("orders", mainPlace, storage);
    expect(diagramToReopen(["blog"], mainPlace, storage)).toBeNull();
    expect(lastDiagramId(mainPlace, storage)).toBeNull();
  });

  test("PG-08.9 nothing is remembered on a first visit", () => {
    expect(diagramToReopen(["blog"], mainPlace, fakeStorage())).toBeNull();
  });

  test("PG-01.4 the playground and the server's diagrams each remember their own", () => {
    const storage = fakeStorage();
    rememberLastDiagram("orders", mainPlace, storage);
    rememberLastDiagram("blog", playgroundPlace, storage);

    expect(diagramToReopen(["orders", "blog"], mainPlace, storage)).toBe("orders");
    expect(diagramToReopen(["orders"], playgroundPlace, storage)).toBeNull();
    expect(lastDiagramId(mainPlace, storage)).toBe("orders");
  });

  test("storage errors are ignored", () => {
    expect(() => rememberLastDiagram("orders", mainPlace, brokenStorage)).not.toThrow();
    expect(() => forgetLastDiagram(mainPlace, brokenStorage)).not.toThrow();
    expect(lastDiagramId(mainPlace, brokenStorage)).toBeNull();
    expect(diagramToReopen(["orders"], mainPlace, brokenStorage)).toBeNull();
  });
});
