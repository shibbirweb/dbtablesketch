// What a tools page shows of its text, read by the real core in a worker (IM-12.2).
import { afterEach, describe, expect, test, vi } from "vitest";

import { startCoreWorker } from "#lib/core";
import { CoreSession } from "#lib/state/core-session.svelte.ts";

import { TextToDiagramState } from "./text-to-diagram-state.svelte.ts";
import type { ToolText } from "./tool-pages.ts";

const postgresqlSql = [
  "CREATE TABLE users (id bigserial PRIMARY KEY, profile jsonb);",
  "CREATE TABLE posts (id bigserial PRIMARY KEY, user_id bigint REFERENCES users (id));",
].join("\n");

const openStates: TextToDiagramState[] = [];
const sessions: { session: CoreSession; close: ReturnType<typeof vi.spyOn> }[] = [];

afterEach(() => {
  for (const toolState of openStates.splice(0)) {
    toolState.close();
  }
  sessions.splice(0);
});

async function startSession(): Promise<CoreSession> {
  const session = new CoreSession(startCoreWorker());
  sessions.push({ session, close: vi.spyOn(session, "close") });
  await session.start("test");
  return session;
}

function openState(format: "sql" | "dbml", initialText: ToolText | null = null) {
  const toolState = new TextToDiagramState({ format, startSession, initialText });
  openStates.push(toolState);
  return toolState;
}

async function expectRead(toolState: TextToDiagramState) {
  await vi.waitFor(() => expect(toolState.isReading).toBe(false), { timeout: 10_000 });
}

describe("reading a tools page's text", () => {
  test("IM-12.2 SQL gives its counts, its detected dialect and what was skipped", async () => {
    const toolState = openState("sql");
    expect(toolState.canCreate).toBe(false);
    toolState.changeText(`${postgresqlSql}\nCREATE VIEW names AS SELECT id FROM posts;`);
    expect(toolState.isReading).toBe(true);
    expect(toolState.canCreate).toBe(false);
    await expectRead(toolState);
    expect(toolState.reading?.stats).toMatchObject({ tables: 2, relationships: 1 });
    expect(toolState.reading?.dialect).toBe("postgresql");
    expect(toolState.reading?.skipped[0]?.line).toBe(3);
    expect(toolState.canCreate).toBe(true);
  });

  test("IM-12.2 a text that cannot be read shows its line and column, and the next one is read in the same core", async () => {
    const toolState = openState("dbml");
    toolState.changeText("Table users {\n  id int [pk\n}");
    await expectRead(toolState);
    expect(toolState.problem).toMatch(/^Line \d+, column \d+: /);
    expect(toolState.reading).toBeNull();
    expect(toolState.canCreate).toBe(false);

    toolState.changeText("Table users {\n  id int [pk]\n}");
    await expectRead(toolState);
    expect(toolState.problem).toBeNull();
    expect(toolState.canCreate).toBe(true);
    expect(sessions).toHaveLength(1);
  });

  test("IM-12.2 a text with nothing to draw, and an empty one, cannot make a diagram", async () => {
    const toolState = openState("sql");
    toolState.changeText("DROP TABLE users;");
    await expectRead(toolState);
    expect(toolState.reading).not.toBeNull();
    expect(toolState.hasContent).toBe(false);
    expect(toolState.canCreate).toBe(false);

    toolState.changeText("  ");
    expect(toolState.isReading).toBe(false);
    expect(toolState.reading).toBeNull();
  });

  test("IM-12.2 only the newest text's answer is shown", async () => {
    // The core starts only once the second text is in, so the first is still being read then.
    let startCore = () => {};
    const coreMayStart = new Promise<void>((resolve) => (startCore = resolve));
    let hasAskedForCore = false;
    const toolState = new TextToDiagramState({
      format: "sql",
      startSession: async () => {
        hasAskedForCore = true;
        await coreMayStart;
        return startSession();
      },
      initialText: { text: postgresqlSql, dialect: null },
    });
    openStates.push(toolState);
    await vi.waitFor(() => expect(hasAskedForCore).toBe(true));
    toolState.changeText("CREATE TABLE only_one (id int PRIMARY KEY);");
    startCore();
    const shownTableCounts: number[] = [];
    await vi.waitFor(
      () => {
        if (toolState.reading !== null) {
          shownTableCounts.push(toolState.reading.stats.tables);
        }
        expect(toolState.isReading).toBe(false);
      },
      { timeout: 10_000, interval: 5 },
    );
    expect(new Set(shownTableCounts)).toEqual(new Set([1]));
  });

  test("IM-12.1 IM-12.2 a chosen dialect reads the text again, and Auto-detect detects it", async () => {
    const toolState = openState("sql", { text: postgresqlSql, dialect: "mysql" });
    await expectRead(toolState);
    expect(toolState.reading?.dialect).toBe("mysql");
    toolState.chooseDialect(null);
    await expectRead(toolState);
    expect(toolState.reading?.dialect).toBe("postgresql");
  });

  test("IM-12.2 a core that does not start is a problem, and the next text starts another", async () => {
    let startCount = 0;
    const toolState = new TextToDiagramState({
      format: "sql",
      startSession: async () => {
        startCount += 1;
        if (startCount === 1) {
          throw new Error("The core did not start.");
        }
        return startSession();
      },
    });
    openStates.push(toolState);
    toolState.changeText(postgresqlSql);
    await expectRead(toolState);
    expect(toolState.problem).toBe("The core did not start.");
    toolState.changeText(`${postgresqlSql}\n`);
    await expectRead(toolState);
    expect(toolState.canCreate).toBe(true);
  });

  test("leaving the page ends its core, also one that is still starting", async () => {
    const readState = openState("sql", { text: postgresqlSql, dialect: null });
    await expectRead(readState);
    readState.close();
    expect(sessions[0]?.close).toHaveBeenCalled();

    const startingState = openState("sql", { text: postgresqlSql, dialect: null });
    await vi.waitFor(() => expect(sessions).toHaveLength(2));
    startingState.close();
    await vi.waitFor(() => expect(sessions[1]?.close).toHaveBeenCalled());
  });
});
