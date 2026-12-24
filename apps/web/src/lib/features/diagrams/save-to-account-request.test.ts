import { expect, test } from "vitest";

import {
  markMoveRequested,
  signInAddressForMove,
  takeMoveRequest,
} from "./save-to-account-request.ts";

const moveAddress = new URL("https://diagrams.example.com/draw/d/some-id?move=1");

function fakeTabStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
}

test("PG-03.1 the sign-in page's next is the diagram with move=1", () => {
  const address = new URL(
    signInAddressForMove("/login", "/draw/d/some-id"),
    "https://diagrams.example.com",
  );
  expect(address.pathname).toBe("/login");
  expect(address.searchParams.get("next")).toBe("/draw/d/some-id?move=1");
});

test("PG-03.1 a move counts once, in the tab that asked for it", () => {
  const storage = fakeTabStorage();
  markMoveRequested("some-id", storage);
  expect(takeMoveRequest("some-id", moveAddress, storage)).toBe(true);
  expect(takeMoveRequest("some-id", moveAddress, storage)).toBe(false);
});

test("PG-03.1 someone else's link with move=1 moves nothing", () => {
  expect(takeMoveRequest("some-id", moveAddress, fakeTabStorage())).toBe(false);
});

test("PG-03.1 opening an editor without move=1, or another diagram's, drops the mark", () => {
  const storage = fakeTabStorage();
  markMoveRequested("some-id", storage);
  const plainAddress = new URL("https://diagrams.example.com/draw/d/some-id");
  expect(takeMoveRequest("some-id", plainAddress, storage)).toBe(false);
  expect(takeMoveRequest("some-id", moveAddress, storage)).toBe(false);

  markMoveRequested("another-id", storage);
  expect(takeMoveRequest("some-id", moveAddress, storage)).toBe(false);
  expect(takeMoveRequest("another-id", moveAddress, storage)).toBe(false);
});
