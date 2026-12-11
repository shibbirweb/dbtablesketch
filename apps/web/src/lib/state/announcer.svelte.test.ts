// The announcer behind the editor's live region (TH-04.3).
import { describe, expect, test } from "vitest";

import { Announcer } from "./announcer.svelte.ts";

function nextTurn(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe("Announcer", () => {
  test("TH-04.3 says a message on the next turn", async () => {
    const announcer = new Announcer();
    announcer.say("Table users added");
    expect(announcer.message).toBe("");
    await nextTurn();
    expect(announcer.message).toBe("Table users added");
  });

  test("TH-04.3 a repeated message is cleared and said again", async () => {
    const announcer = new Announcer();
    announcer.say("Move table");
    await nextTurn();
    announcer.say("Move table");
    expect(announcer.message).toBe("");
    await nextTurn();
    expect(announcer.message).toBe("Move table");
  });

  test("TH-04.3 of several messages in one turn only the last is said", async () => {
    const announcer = new Announcer();
    announcer.say("Add column");
    announcer.say("Column email added to users");
    await nextTurn();
    expect(announcer.message).toBe("Column email added to users");
    await nextTurn();
    expect(announcer.message).toBe("Column email added to users");
  });
});
