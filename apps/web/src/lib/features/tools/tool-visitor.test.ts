import { expect, test } from "vitest";

import type { AuthUser } from "#lib/server-api/auth-client.ts";

import { readToolVisitor } from "./tool-visitor.ts";

const signedInUser = { email: "ada@example.com" } as AuthUser;

function authClientAnswering(user: AuthUser | null) {
  return { currentUser: async () => user };
}

function playgroundAnswering(isOpen: boolean) {
  return { readStatus: async () => ({ isOpen, tableCap: null }) };
}

const failing = async () => {
  throw new Error("no answer");
};

test("PG-06.2 signed out, an open playground takes the diagram and a closed one asks for signing in", async () => {
  const signedOut = authClientAnswering(null);
  expect(await readToolVisitor(signedOut, playgroundAnswering(true))).toBe("playground");
  expect(await readToolVisitor(signedOut, playgroundAnswering(false))).toBe("needs_sign_in");
  expect(await readToolVisitor(signedOut, { readStatus: failing })).toBe("needs_sign_in");
});

test("IM-12.3 signed in, or without an answer about the session, the diagram is the server's", async () => {
  const neverAsked = { readStatus: failing };
  expect(await readToolVisitor(authClientAnswering(signedInUser), neverAsked)).toBe("signed_in");
  expect(await readToolVisitor({ currentUser: failing }, playgroundAnswering(true))).toBe(
    "signed_in",
  );
});
