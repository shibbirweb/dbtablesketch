import type { Dialect, InputFormat } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { CoreRequestError } from "#lib/core";

import { ImportFlow } from "./import-flow.svelte.ts";
import type { ImportReading, ImportSource } from "./import-source.ts";

type ParseCall = { text: string; format?: InputFormat; dialect?: Dialect };

/** A source that reads every input as SQL, in the dialect asked for or MySQL. */
function fakeSource(
  options: {
    problem?: string;
    /** A format the input cannot be read as when it is chosen. */
    unreadableFormat?: InputFormat;
    clashes?: Partial<ImportReading>;
  } = {},
) {
  const parseCalls: ParseCall[] = [];
  const discarded: string[] = [];
  const applied: { importId: string; onConflict: string }[] = [];
  let readingNumber = 0;
  const source: ImportSource = {
    parse: async (bytes, format, dialect) => {
      parseCalls.push({ text: new TextDecoder().decode(bytes), format, dialect });
      if (options.problem) {
        throw new CoreRequestError("parse_error", options.problem, "import.parse");
      }
      if (format !== undefined && format === options.unreadableFormat) {
        throw new CoreRequestError("parse_error", `not ${format}`, "import.parse");
      }
      readingNumber += 1;
      const reading: ImportReading = {
        import_id: `reading-${readingNumber}`,
        format: format ?? "sql",
        dialect: dialect ?? "mysql",
        stats: { tables: 2, columns: 5, relationships: 1, indexes: 1, groups: 0, notes: 0 },
        warnings: [{ line: 3, message: "column type geometry read as text" }],
        skipped: [{ line: 9, statement: "CREATE VIEW recent AS SELECT 1" }],
        conflicts: ["orders"],
        conflicting_groups: [],
        conflicting_enums: [],
        ...options.clashes,
      };
      return reading;
    },
    discard: async (importId) => {
      discarded.push(importId);
    },
    apply: async (importId, onConflict) => {
      applied.push({ importId, onConflict });
    },
  };
  return { source, parseCalls, discarded, applied };
}

describe("import flow", () => {
  test("IM-02.1 a new format or dialect reads the input again and discards the old reading", async () => {
    const { source, parseCalls, discarded } = fakeSource();
    const flow = new ImportFlow(source);
    flow.pastedText = "CREATE TABLE orders (id int);";
    await flow.goNext();
    expect(flow.format).toBe("sql");
    expect(flow.dialect).toBe("mysql");

    await flow.chooseDialect("postgresql");
    expect(discarded).toEqual(["reading-1"]);
    expect(parseCalls[1]).toEqual({
      text: "CREATE TABLE orders (id int);",
      format: "sql",
      dialect: "postgresql",
    });
    expect(flow.reading?.import_id).toBe("reading-2");
    expect(flow.dialect).toBe("postgresql");

    await flow.chooseFormat("dbtablesketch");
    expect(discarded).toEqual(["reading-1", "reading-2"]);
    expect(parseCalls[2]).toEqual({
      text: "CREATE TABLE orders (id int);",
      format: "dbtablesketch",
      dialect: undefined,
    });
    expect(flow.format).toBe("dbtablesketch");
  });

  test("IM-10.7 a Rails file keeps its format when another database is chosen, as SQL does", async () => {
    const { source, parseCalls } = fakeSource();
    const flow = new ImportFlow(source);
    flow.pastedText = "ActiveRecord::Schema.define do\nend";
    await flow.goNext();

    await flow.chooseFormat("rails");
    await flow.chooseDialect("postgresql");
    await flow.chooseFormat("sql");
    await flow.chooseFormat("dbtablesketch");

    const readAs = parseCalls.map(({ format, dialect }) => ({ format, dialect }));
    expect(readAs).toEqual([
      { format: undefined, dialect: undefined },
      { format: "rails", dialect: "mysql" },
      { format: "rails", dialect: "postgresql" },
      { format: "sql", dialect: "postgresql" },
      { format: "dbtablesketch", dialect: undefined },
    ]);
  });

  test("IM-04.1 a reading's counts, warnings and skipped statements are kept for the dialog", async () => {
    const { source } = fakeSource();
    const flow = new ImportFlow(source);
    await flow.chooseFile(new File(["CREATE TABLE orders (id int);"], "shop.sql"));
    await flow.goNext();

    expect(flow.fileName).toBe("shop.sql");
    expect(flow.isReading).toBe(false);
    expect(flow.reading?.stats).toEqual({
      tables: 2,
      columns: 5,
      relationships: 1,
      indexes: 1,
      groups: 0,
      notes: 0,
    });
    expect(flow.reading?.warnings).toEqual([
      { line: 3, message: "column type geometry read as text" },
    ]);
    expect(flow.reading?.skipped).toEqual([
      { line: 9, statement: "CREATE VIEW recent AS SELECT 1" },
    ]);
    expect(flow.reading?.conflicts).toEqual(["orders"]);
    expect(flow.canImport).toBe(true);
  });

  test("IM-11.2 the name clash step shows when a table, a group or an enum has a taken name", async () => {
    const none = { conflicts: [], conflicting_groups: [], conflicting_enums: [] };
    const readings: [Partial<ImportReading>, boolean, boolean][] = [
      [none, false, true],
      [{ ...none, conflicts: ["orders"] }, true, true],
      [{ ...none, conflicting_groups: ["Sales"] }, true, false],
      [{ ...none, conflicts: ["orders"], conflicting_enums: ["order_status"] }, true, false],
    ];
    for (const [clashes, hasConflicts, hasOnlyTableConflicts] of readings) {
      const flow = new ImportFlow(fakeSource({ clashes }).source);
      expect(flow.hasConflicts).toBe(false);
      flow.pastedText = "{}";
      await flow.goNext();
      expect(flow.hasConflicts).toBe(hasConflicts);
      expect(flow.hasOnlyTableConflicts).toBe(hasOnlyTableConflicts);
    }
  });

  test("readFileBytes reads a dropped file as an upload", async () => {
    const { source, parseCalls } = fakeSource();
    const flow = new ImportFlow(source);
    const bytes = new TextEncoder().encode("CREATE TABLE gift_cards (id int);")
      .buffer as ArrayBuffer;
    await flow.readFileBytes("gift-cards.sql", bytes);

    expect(flow.sourceKind).toBe("upload");
    expect(flow.fileName).toBe("gift-cards.sql");
    expect(parseCalls).toEqual([
      { text: "CREATE TABLE gift_cards (id int);", format: undefined, dialect: undefined },
    ]);
    expect(flow.reading?.import_id).toBe("reading-1");
    expect(flow.canImport).toBe(true);
  });

  test("closing discards the reading", async () => {
    const { source, discarded } = fakeSource();
    const flow = new ImportFlow(source);
    flow.pastedText = "CREATE TABLE orders (id int);";
    await flow.goNext();
    flow.conflictChoice = "override";

    await flow.close();

    expect(discarded).toEqual(["reading-1"]);
    expect(flow.reading).toBeNull();
    expect(flow.pastedText).toBe("");
    expect(flow.conflictChoice).toBe("keep_both");
    expect(flow.canImport).toBe(false);
  });

  test("a parse error shows its message and no reading", async () => {
    const { source } = fakeSource({ problem: "Line 1: expected a statement" });
    const flow = new ImportFlow(source);
    flow.pastedText = "not sql at all";
    await flow.goNext();

    expect(flow.problem).toBe("Line 1: expected a statement");
    expect(flow.reading).toBeNull();
    expect(flow.isReading).toBe(false);
    expect(flow.canImport).toBe(false);
  });

  test("Import applies the reading with the chosen name clash handling and starts over", async () => {
    const { source, applied, discarded } = fakeSource();
    const flow = new ImportFlow(source);
    flow.pastedText = "CREATE TABLE orders (id int);";
    await flow.goNext();
    flow.conflictChoice = "override";

    await flow.apply();

    expect(applied).toEqual([{ importId: "reading-1", onConflict: "override" }]);
    expect(discarded).toEqual([]);
    expect(flow.reading).toBeNull();
  });
});

describe("import steps", () => {
  test("IM-14.1 IM-14.2 Next is off while the source is empty, and opens Options once the input is read", async () => {
    const { source, parseCalls } = fakeSource();
    const flow = new ImportFlow(source);
    expect(flow.step).toBe("source");
    expect(flow.canGoNext).toBe(false);
    flow.pastedText = "  \n";
    expect(flow.canGoNext).toBe(false);
    await flow.goNext();
    expect(parseCalls).toEqual([]);

    flow.pastedText = "CREATE TABLE orders (id int);";
    expect(flow.canGoNext).toBe(true);
    const reading = flow.goNext();
    expect(flow.isReading).toBe(true);
    expect(flow.canGoNext).toBe(false);
    expect(flow.step).toBe("source");
    await reading;
    expect(flow.step).toBe("options");

    await flow.goNext();
    expect(flow.step).toBe("review");
    expect(flow.canGoNext).toBe(false);
    expect(parseCalls).toHaveLength(1);
  });

  test("IM-14.1 each source keeps what it holds, and Next is off for the empty one", async () => {
    const flow = new ImportFlow(fakeSource().source);
    flow.pastedText = "CREATE TABLE orders (id int);";
    flow.chooseSource("upload");
    expect(flow.canGoNext).toBe(false);
    await flow.chooseFile(new File(["CREATE TABLE users (id int);"], "users.sql"));
    expect(flow.canGoNext).toBe(true);
    expect(flow.reading).toBeNull();
    flow.chooseSource("paste");
    expect(flow.pastedText).toBe("CREATE TABLE orders (id int);");
    expect(flow.fileName).toBe("users.sql");
  });

  test("IM-14.2 an input that cannot be read keeps the dialog on Source with the message", async () => {
    const flow = new ImportFlow(fakeSource({ problem: "Line 1, column 4: expected" }).source);
    flow.pastedText = "nothing";
    await flow.goNext();
    expect(flow.step).toBe("source");
    expect(flow.stepProblem).toBe("Line 1, column 4: expected");
    expect(flow.canGoNext).toBe(true);
    flow.chooseSource("upload");
    expect(flow.stepProblem).toBeNull();
  });

  test("IM-14.3 a format that cannot be read says so on Options and can be changed back", async () => {
    const { source, parseCalls } = fakeSource({ unreadableFormat: "dbml" });
    const flow = new ImportFlow(source);
    flow.pastedText = "CREATE TABLE orders (id int);";
    await flow.goNext();
    await flow.chooseFormat("dbml");
    expect(flow.step).toBe("options");
    expect(flow.stepProblem).toBe("not dbml");
    expect(flow.format).toBe("dbml");
    expect(flow.canGoNext).toBe(false);

    // On Source the message is not about the input; Next tries the kept choice again.
    flow.goBack();
    expect(flow.stepProblem).toBeNull();
    expect(flow.canGoNext).toBe(true);
    await flow.goNext();
    expect(parseCalls.at(-1)).toMatchObject({ format: "dbml", dialect: "mysql" });
    expect(flow.step).toBe("options");
    expect(flow.stepProblem).toBe("not dbml");

    await flow.chooseFormat("sql");
    expect(flow.stepProblem).toBeNull();
    expect(flow.canGoNext).toBe(true);
  });

  test("IM-14.5 Back keeps every choice, and only a changed input is read again", async () => {
    const { source, parseCalls, discarded } = fakeSource();
    const flow = new ImportFlow(source);
    flow.pastedText = "CREATE TABLE orders (id int);";
    await flow.goNext();
    await flow.chooseDialect("postgresql");
    flow.conflictChoice = "override";
    await flow.goNext();
    flow.goBack();
    expect(flow.step).toBe("options");
    flow.goBack();
    expect(flow.step).toBe("source");
    flow.goBack();
    expect(flow.step).toBe("source");

    await flow.goNext();
    expect(parseCalls).toHaveLength(2);
    expect(flow.step).toBe("options");
    expect(flow.dialect).toBe("postgresql");
    expect(flow.conflictChoice).toBe("override");

    flow.goBack();
    flow.pastedText = "CREATE TABLE users (id int);";
    await flow.goNext();
    expect(parseCalls[2]).toEqual({
      text: "CREATE TABLE users (id int);",
      format: undefined,
      dialect: undefined,
    });
    expect(discarded).toEqual(["reading-1", "reading-2"]);
    expect(flow.conflictChoice).toBe("keep_both");
  });

  test("IM-14.5 a file chosen again is read again", async () => {
    const { source, parseCalls } = fakeSource();
    const flow = new ImportFlow(source);
    await flow.chooseFile(new File(["CREATE TABLE users (id int);"], "users.sql"));
    await flow.goNext();
    flow.goBack();
    await flow.goNext();
    expect(parseCalls).toHaveLength(1);
    flow.goBack();
    await flow.chooseFile(new File(["CREATE TABLE users (id int);"], "users.sql"));
    await flow.goNext();
    expect(parseCalls).toHaveLength(2);
  });

  test("IM-14.5 closing discards a reading on its way, and the dialog starts over on Source", async () => {
    const { source, discarded } = fakeSource();
    const flow = new ImportFlow(source);
    flow.pastedText = "CREATE TABLE orders (id int);";
    const reading = flow.goNext();
    await flow.close();
    await reading;
    expect(discarded).toEqual(["reading-1"]);
    expect(flow.step).toBe("source");
    expect(flow.reading).toBeNull();
    expect(flow.isReading).toBe(false);
  });

  test("IM-14.6 a dropped file opens Options, or Source with the message when it cannot be read", async () => {
    const bytes = new TextEncoder().encode("CREATE TABLE orders (id int);").buffer as ArrayBuffer;
    const flow = new ImportFlow(fakeSource().source);
    const reading = flow.readFileBytes("orders.sql", bytes);
    expect(flow.step).toBe("options");
    await reading;
    expect(flow.step).toBe("options");
    expect(flow.canGoNext).toBe(true);

    const failingFlow = new ImportFlow(fakeSource({ problem: "Line 1: no" }).source);
    await failingFlow.readFileBytes("orders.sql", bytes);
    expect(failingFlow.step).toBe("source");
    expect(failingFlow.stepProblem).toBe("Line 1: no");
    expect(failingFlow.fileName).toBe("orders.sql");
  });
});
