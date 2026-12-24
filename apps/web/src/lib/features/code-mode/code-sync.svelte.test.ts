import { ChangeSet } from "@codemirror/state";
import type { TextChange } from "@dbtablesketch/core-protocol";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { CodeSync, typingPauseMilliseconds } from "./code-sync.svelte.ts";
import { SimulatedCodeCore } from "./simulated-code-core.ts";
import * as typedChanges from "./typed-changes.ts";

const shop = "Table shops {\n  id int\n}\n";

async function startedSync(core: SimulatedCodeCore) {
  const onRewritten = vi.fn();
  const sync = new CodeSync(core, { onRewritten, loadTypedChanges: async () => typedChanges });
  await sync.start();
  const type = (from: number, insert: string, to = from) =>
    sync.type(ChangeSet.of({ from, to, insert }, sync.text().length, "\n"));
  return { sync, type };
}

const errorAt = (from: number, to: number) => ({
  from,
  to,
  severity: "error" as const,
  message: "This table has no closing }",
});

describe("the code editor in step with the core", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  test("CM-03.5 a burst is one edit, sent once typing stopped for the pause", async () => {
    const core = new SimulatedCodeCore(shop);
    const { sync, type } = await startedSync(core);
    type(22, "\n  name");
    await vi.advanceTimersByTimeAsync(typingPauseMilliseconds - 50);
    type(29, " text");
    await vi.advanceTimersByTimeAsync(typingPauseMilliseconds - 50);
    expect(core.editsReceived).toEqual([]);
    expect(sync.isAhead).toBe(true);
    await vi.advanceTimersByTimeAsync(50);
    expect(core.editsReceived).toHaveLength(1);
    expect(core.text).toBe("Table shops {\n  id int\n  name text\n}\n");
    expect(sync.isAhead).toBe(false);
  });

  test("CM-04.6 what waits is sent at once when something needs it", async () => {
    const core = new SimulatedCodeCore(shop);
    const { sync, type } = await startedSync(core);
    type(0, "// The shop\n");
    await sync.whenSent();
    expect(core.text).toBe(`// The shop\n${shop}`);
    await vi.advanceTimersByTimeAsync(1000);
    expect(core.editsReceived).toHaveLength(1);
  });

  test("CM-04.6 a canvas edit that comes first refuses the typed one, which is sent again behind it", async () => {
    const core = new SimulatedCodeCore(shop);
    const { sync, type } = await startedSync(core);
    core.isSlow = true;
    type(22, "\n  name text");
    sync.sendNow();
    core.changeOutside([{ from: 6, to: 11, insert: "stores" }]);
    core.isSlow = false;
    core.answerNext();
    await sync.whenSent();
    expect(core.text).toBe("Table stores {\n  id int\n  name text\n}\n");
    expect(sync.text()).toBe(core.text);
    expect(core.editsReceived.map((edit) => edit.editor_revision)).toEqual([1, 2]);
  });

  test("one edit is on its way at a time, and what is typed meanwhile follows its answer", async () => {
    const core = new SimulatedCodeCore(shop);
    const { sync, type } = await startedSync(core);
    core.isSlow = true;
    type(0, "a");
    sync.sendNow();
    type(1, "b");
    await vi.advanceTimersByTimeAsync(typingPauseMilliseconds);
    expect(core.editsReceived).toHaveLength(1);
    core.answerNext();
    await vi.advanceTimersByTimeAsync(0);
    expect(core.editsReceived).toHaveLength(2);
    core.answerNext();
    await vi.advanceTimersByTimeAsync(0);
    expect(core.text).toBe(`ab${shop}`);
    expect(sync.isAhead).toBe(false);
  });

  test("CM-04.5 the editor gets the core's edits, and one that did not come is read again", async () => {
    const core = new SimulatedCodeCore(shop);
    const { sync } = await startedSync(core);
    const applyEdit = vi.fn();
    sync.attach({
      applyEdit,
      replace: () => {},
      showDiagnostics: () => {},
      goTo: () => {},
      jumpTo: () => {},
    });
    core.changeOutside([{ from: 6, to: 11, insert: "stores" }]);
    expect(applyEdit).toHaveBeenCalledOnce();
    core.changeOutside([{ from: 0, to: 0, insert: "// one\n" }], { isTold: false });
    core.changeOutside([{ from: 0, to: 0, insert: "// two\n" }]);
    await vi.advanceTimersByTimeAsync(0);
    expect(sync.text()).toBe(core.text);
    expect(core.openCount).toBe(2);
  });

  test("CM-05.4 errors move with what is typed, and are counted without the notices", async () => {
    const core = new SimulatedCodeCore(shop);
    core.diagnostics = [
      errorAt(16, 18),
      { from: 0, to: 5, severity: "notice", message: "Not shown on the diagram yet" },
    ];
    const { sync, type } = await startedSync(core);
    expect(sync.errorCount).toBe(1);
    expect(sync.placeOf(sync.diagnostics[0]!.from)).toEqual({ line: 2, column: 3 });
    type(0, "// 🛒 shop\n");
    expect(sync.placeOf(sync.diagnostics[0]!.from)).toEqual({ line: 3, column: 3 });
    expect(sync.placeOf(5)).toEqual({ line: 1, column: 5 });
  });

  test("a text that could not be read is kept and says so", async () => {
    const core = new SimulatedCodeCore(shop);
    const { sync, type } = await startedSync(core);
    core.isReaderBroken = true;
    type(0, "// one\n");
    await sync.whenSent();
    expect(core.text).toBe(`// one\n${shop}`);
    expect(sync.isAhead).toBe(false);
    expect(sync.readProblem).toBe("The reader did not load");
    core.isReaderBroken = false;
    type(0, "// two\n");
    await sync.whenSent();
    expect(sync.readProblem).toBeNull();
    expect(core.text).toBe(`// two\n// one\n${shop}`);
  });

  test("a save does not wait for a core that is silent", async () => {
    const core = new SimulatedCodeCore(shop);
    const { sync, type } = await startedSync(core);
    core.isSlow = true;
    type(0, "a");
    let isDone = false;
    void sync.whenSent().then(() => (isDone = true));
    await vi.advanceTimersByTimeAsync(2900);
    expect(isDone).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(isDone).toBe(true);
  });

  test("hiding the editor sends what was typed, then lets go of the text", async () => {
    const core = new SimulatedCodeCore(shop);
    const { sync, type } = await startedSync(core);
    type(0, "// one\n");
    sync.stop();
    await vi.advanceTimersByTimeAsync(0);
    expect(core.text).toBe(`// one\n${shop}`);
    expect(core.closeCount).toBe(1);
    await sync.start();
    expect(sync.text()).toBe(core.text);
  });

  test("CM-04.7 a hidden text with errors is followed until they are gone", async () => {
    const core = new SimulatedCodeCore(shop);
    const { sync } = await startedSync(core);
    core.diagnostics = [errorAt(0, 5)];
    core.tellDiagnostics();
    sync.stop();
    await vi.advanceTimersByTimeAsync(0);
    expect(core.closeCount).toBe(0);
    expect(sync.errorCount).toBe(1);
    core.diagnostics = [];
    core.changeOutside([{ from: 0, to: 0, insert: "\n" }]);
    core.tellDiagnostics();
    await vi.advanceTimersByTimeAsync(0);
    expect(sync.errorCount).toBe(0);
    expect(core.closeCount).toBe(1);
  });

  test("another document leaves nothing of the last one, also not a late answer", async () => {
    const core = new SimulatedCodeCore(shop);
    const { sync, type } = await startedSync(core);
    core.isSlow = true;
    type(0, "a");
    sync.sendNow();
    sync.forget();
    core.isSlow = false;
    core.text = "Table b {\n}\n";
    core.revision = 1;
    await sync.start();
    expect(sync.text()).toBe("Table b {\n}\n");
    expect(sync.isAhead).toBe(false);
  });

  /** An editor that makes what it is given, and hands on what counts as typed. */
  function attachEditor(sync: CodeSync) {
    const replace = vi.fn((changes: readonly TextChange[]) =>
      sync.type(ChangeSet.of([...changes], sync.text().length, "\n")),
    );
    sync.attach({
      applyEdit: vi.fn(),
      replace,
      showDiagnostics: vi.fn(),
      goTo: vi.fn(),
      jumpTo: vi.fn(),
    });
    return replace;
  }

  test("CM-08.2 formatting sends what was typed first, and is then one edit of its own", async () => {
    const core = new SimulatedCodeCore(shop);
    const { sync, type } = await startedSync(core);
    const replace = attachEditor(sync);
    type(22, "\n  name text");
    expect(await sync.format()).toBeNull();
    expect(replace).toHaveBeenCalledTimes(1);
    await sync.whenSent();
    expect(core.text).toBe("Table shops {\nid int\nname text\n}\n");
    expect(core.editsReceived).toHaveLength(2);
    expect(await sync.format()).toBeNull();
    expect(replace).toHaveBeenCalledTimes(1);
  });

  test("CM-08.2 a formatting that was overtaken by typing is made for the new text", async () => {
    const core = new SimulatedCodeCore(shop);
    const { sync, type } = await startedSync(core);
    const replace = attachEditor(sync);
    core.onFormat = () => {
      core.onFormat = null;
      type(0, "  // The shop\n");
    };
    expect(await sync.format()).toBeNull();
    await sync.whenSent();
    expect(core.formatCount).toBe(2);
    expect(replace).toHaveBeenCalledTimes(1);
    expect(core.text).toBe("// The shop\nTable shops {\nid int\n}\n");
  });

  test("CM-08.2 a code with errors is left as it is, and the reason is given", async () => {
    const core = new SimulatedCodeCore(shop);
    core.diagnostics = [errorAt(0, 5)];
    const { sync } = await startedSync(core);
    const replace = attachEditor(sync);
    expect(await sync.format()).toBe("Fix the errors to format the code.");
    expect(replace).not.toHaveBeenCalled();
  });

  test("CM-10.1 the whole code is the editor's, and the core's when no editor shows it", async () => {
    const core = new SimulatedCodeCore(shop);
    const { sync, type } = await startedSync(core);
    expect(await sync.wholeText()).toBe(shop);
    attachEditor(sync);
    type(0, "// typed\n");
    expect(await sync.wholeText()).toBe(`// typed\n${shop}`);
  });
});
