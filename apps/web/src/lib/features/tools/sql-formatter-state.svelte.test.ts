// What the SQL formatter shows of its text, formatted by the real core in a worker (TL-01).
import { afterEach, describe, expect, test, vi } from "vitest";

import { startCoreWorker } from "#lib/core";
import { toolsMessages } from "#lib/i18n/tools-messages.ts";
import { CoreSession } from "#lib/state/core-session.svelte.ts";

import { handOverToolText, takeHandedOverText } from "./handed-over-text.ts";
import { SqlFormatterPreferences } from "./sql-formatter-preferences.svelte.ts";
import { offsetOfPlace, SqlFormatterState } from "./sql-formatter-state.svelte.ts";

const openStates: SqlFormatterState[] = [];
let startCount = 0;

afterEach(() => {
  for (const formatter of openStates.splice(0)) {
    formatter.close();
  }
  startCount = 0;
});

async function startSession(): Promise<CoreSession> {
  startCount += 1;
  const session = new CoreSession(startCoreWorker());
  await session.start("test");
  return session;
}

function openState(initialText: string | null = null, start = startSession) {
  const formatter = new SqlFormatterState({
    startSession: start,
    preferences: new SqlFormatterPreferences(null),
    initialText,
  });
  openStates.push(formatter);
  return formatter;
}

async function expectFormatted(formatter: SqlFormatterState) {
  await vi.waitFor(() => expect(formatter.isFormatting).toBe(false), { timeout: 10_000 });
}

describe("the SQL formatter's state", () => {
  test("TL-01.1 TL-01.2 the output follows the text, the options and the database", async () => {
    const formatter = openState();
    expect(formatter.newestOutput).toBeNull();
    formatter.changeText("select id from users where a=1 and b=2;");
    expect(formatter.isFormatting).toBe(true);
    await expectFormatted(formatter);
    const firstOutput = formatter.output;
    expect(firstOutput).toMatch(/^select\n {2}id\nfrom\n/);
    expect(formatter.newestOutput).toBe(firstOutput);

    formatter.changeOptions({ keyword_case: "upper" });
    // The last output stays, but it is not the newest.
    expect(formatter.output).toBe(firstOutput);
    expect(formatter.newestOutput).toBeNull();
    await expectFormatted(formatter);
    expect(formatter.output).toMatch(/^SELECT\n {2}id\nFROM\n/);

    formatter.resetOptions();
    await expectFormatted(formatter);
    expect(formatter.output).toBe(firstOutput);

    formatter.changeText("select [a b] from t");
    formatter.chooseDialect("sqlserver");
    await expectFormatted(formatter);
    expect(formatter.output).toContain("[a b]");
    expect(startCount).toBe(1);
  }, 30_000);

  test("TL-01.5 an unclosed string shows its place and no output, and the next text is formatted by the same core", async () => {
    const formatter = openState("select 1;\nselect 'one");
    await expectFormatted(formatter);
    expect(formatter.output).toBeNull();
    expect(formatter.problem).toEqual({
      message: "Line 2, column 8: This string is not closed",
      place: { line: 2, column: 8 },
    });
    formatter.changeText("select 'one'");
    await expectFormatted(formatter);
    expect(formatter.problem).toBeNull();
    expect(formatter.output).toContain("'one'");
    expect(startCount).toBe(1);
  }, 30_000);

  test("TL-01.5 a text over the limit is refused, without a place", async () => {
    const formatter = openState("x".repeat(10 * 1024 * 1024 + 1));
    await expectFormatted(formatter);
    expect(formatter.output).toBeNull();
    expect(formatter.problem).toEqual({
      message: toolsMessages.sqlFormatter.tooLarge,
      place: null,
    });
  }, 30_000);

  test("TL-01.1 an emptied text has no output, also when an answer was on its way", async () => {
    const formatter = openState("select 1");
    formatter.changeText("  ");
    expect(formatter.isFormatting).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(formatter.output).toBeNull();
    expect(formatter.problem).toBeNull();
  });

  test("a core that does not start is a problem, and the next text starts another", async () => {
    let hasFailed = false;
    const formatter = openState("select 1", async () => {
      if (!hasFailed) {
        hasFailed = true;
        throw new Error("The core did not start.");
      }
      return startSession();
    });
    await expectFormatted(formatter);
    expect(formatter.problem).toEqual({ message: "The core did not start.", place: null });
    formatter.changeText("select 2");
    await expectFormatted(formatter);
    expect(formatter.output).toContain("2");
  }, 30_000);
});

test("TL-01.5 a place is found in the text, characters of two units and all", () => {
  expect(offsetOfPlace("select 'one", { line: 1, column: 8 })).toBe(7);
  expect(offsetOfPlace("a\n\nselect '", { line: 3, column: 8 })).toBe(10);
  expect(offsetOfPlace("/* 😀 */ 'x", { line: 1, column: 9 })).toBe(9);
  expect(offsetOfPlace("a", { line: 4, column: 2 })).toBe(1);
});

test("TL-01.6 a handed over text is taken once, by the page it is for", () => {
  const toolText = { text: "select 1", dialect: "sqlite" } as const;
  handOverToolText("sql-to-diagram", toolText);
  expect(takeHandedOverText("dbml-to-diagram")).toBeNull();
  expect(takeHandedOverText("sql-to-diagram")).toEqual(toolText);
  expect(takeHandedOverText("sql-to-diagram")).toBeNull();
});
