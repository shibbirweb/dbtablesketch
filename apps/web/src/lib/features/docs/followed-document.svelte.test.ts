// The docs of a diagram on the server follow its saves (DC-01.4, DC-06.1), with the real core.
import { readFileSync } from "node:fs";

import { afterEach, expect, test, vi } from "vitest";

// app-info.ts reads the build's globals, which Vitest does not define.
vi.mock("#lib/app-info.ts", () => ({ appVersion: "test" }));

import type { PageVisibility } from "#lib/features/sharing/shared-diagram.svelte.ts";
import type { SharedDiagramAnswer } from "#lib/server-api/sharing-client.ts";

import { FollowedDocument } from "./followed-document.svelte.ts";

const shopText = readFileSync(
  new URL(
    "../../../../../../packages/core-protocol/fixtures/online-shop/postgresql.dbts.json",
    import.meta.url,
  ),
  "utf8",
);

function savedAs(name: string, entityTag: string): SharedDiagramAnswer {
  const text = JSON.stringify({ ...JSON.parse(shopText), name });
  const bytes = new TextEncoder().encode(text).buffer as ArrayBuffer;
  return { kind: "diagram", entityTag, diagramId: "online-shop", bytes };
}

const opened: FollowedDocument[] = [];
afterEach(() => {
  for (const followed of opened.splice(0)) {
    followed.close();
  }
});

/** Opens a followed document whose reads give these answers in turn; `askAgain` starts the next. */
function follow(answers: SharedDiagramAnswer[]) {
  const page = Object.assign(new EventTarget(), { visibilityState: "visible" });
  const read = vi.fn(async () => answers.shift() ?? ({ kind: "unchanged" } as const));
  const followed = new FollowedDocument(read, { visibility: page as unknown as PageVisibility });
  opened.push(followed);
  followed.open();
  return { followed, read, askAgain: () => page.dispatchEvent(new Event("visibilitychange")) };
}

test("DC-01.4 every save is another document, and an answer without one changes nothing", async () => {
  const { followed, read, askAgain } = follow([
    savedAs("Online shop", "1"),
    { kind: "unchanged" },
    savedAs("Corner shop", "2"),
  ]);
  await vi.waitFor(() => expect(followed.diagram.state.kind).toBe("shown"));
  expect(followed.document?.name).toBe("Online shop");
  expect(followed.documentVersion).toBe(1);
  askAgain();
  await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(2));
  expect(followed.documentVersion).toBe(1);
  askAgain();
  await vi.waitFor(() => expect(followed.documentVersion).toBe(2));
  expect(followed.document?.name).toBe("Corner shop");
  expect(read.mock.calls).toEqual([[null], ["1"], ["1"]]);
});

test("DC-06.1 a save that cannot be read leaves the docs, and a diagram taken back ends them", async () => {
  const unreadable = new TextEncoder().encode("not a diagram").buffer as ArrayBuffer;
  const { followed, read, askAgain } = follow([
    savedAs("Online shop", "1"),
    { kind: "diagram", entityTag: "2", diagramId: "online-shop", bytes: unreadable },
    { kind: "not_shared" },
  ]);
  await vi.waitFor(() => expect(followed.diagram.state.kind).toBe("shown"));
  askAgain();
  await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(2));
  expect(followed.document?.name).toBe("Online shop");
  await vi.waitFor(() => {
    askAgain();
    expect(followed.diagram.state.kind).toBe("not_shared");
  });
  // The save that failed was asked for again, not taken for the one on the page.
  expect(read.mock.calls.at(-1)).toEqual(["1"]);
});
