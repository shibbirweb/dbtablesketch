import { expect, test } from "vitest";

import type { PlaygroundStatus } from "#lib/server-api/playground-client.ts";

import { findPageAfterSignIn } from "./find-page-after-sign-in.ts";

const moveAddress = new URL(
  "https://diagrams.example.com/sign-up?next=%2Fdraw%2Fd%2Fsome-id%3Fmove%3D1",
);

function playgroundClient(readStatus: () => Promise<PlaygroundStatus>) {
  return { readStatus } as Parameters<typeof findPageAfterSignIn>[1];
}

test("PG-03.1 signing in or up opens the playground's diagram again, with its move", async () => {
  const openPlayground = playgroundClient(async () => ({ isOpen: true, tableCap: null }));
  expect(await findPageAfterSignIn(moveAddress, openPlayground)).toBe("/draw/d/some-id?move=1");
});

test("PG-01.5 a playground that is closed, or does not answer, leads to the start page", async () => {
  const closedPlayground = playgroundClient(async () => ({ isOpen: false, tableCap: null }));
  expect(await findPageAfterSignIn(moveAddress, closedPlayground)).toBe("/");
  const silentPlayground = playgroundClient(async () => {
    throw new Error("no answer");
  });
  expect(await findPageAfterSignIn(moveAddress, silentPlayground)).toBe("/");
});

test("SV-04.1 any other page opens without asking about the playground", async () => {
  const unusedClient = playgroundClient(async () => {
    throw new Error("asked");
  });
  const address = new URL("https://diagrams.example.com/login?next=%2Fd%2Fsome-id");
  expect(await findPageAfterSignIn(address, unusedClient)).toBe("/d/some-id");
});
