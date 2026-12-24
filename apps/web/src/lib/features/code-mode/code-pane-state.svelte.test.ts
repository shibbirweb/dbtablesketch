import { describe, expect, test, vi } from "vitest";

import { CodePaneState, type EditorPlace } from "./code-pane-state.svelte.ts";
import { SimulatedCodeCore } from "./simulated-code-core.ts";

const place = { state: {}, scroll: {} } as EditorPlace;
const text = "Table a {\n}\n";

describe("the code pane's state", () => {
  test("CM-01.1 showing reads the text and hiding lets go of it", async () => {
    const core = new SimulatedCodeCore(text);
    const code = new CodePaneState(core);
    await code.show();
    expect(code.isTextReady).toBe(true);
    expect(code.sync.text()).toBe(text);
    code.hide();
    expect(code.isTextReady).toBe(false);
    await vi.waitFor(() => expect(core.closeCount).toBe(1));
  });

  test("a text that comes after the pane was hidden is not shown", async () => {
    const core = new SimulatedCodeCore(text);
    const code = new CodePaneState(core);
    const showing = code.show();
    code.hide();
    await showing;
    expect(code.isTextReady).toBe(false);
    expect(core.closeCount).toBe(1);
  });

  test("a reading that fails says why, and trying again clears it", async () => {
    const core = new SimulatedCodeCore(text);
    vi.spyOn(core, "open").mockRejectedValueOnce(new Error("No diagram is open"));
    const code = new CodePaneState(core);
    await code.show();
    expect(code.problem).toBe("No diagram is open");
    await code.show();
    expect(code.problem).toBeNull();
    expect(code.sync.text()).toBe(text);
  });

  test("CM-01.3 the editor's place is kept while it is hidden, and not for another document", () => {
    const code = new CodePaneState(new SimulatedCodeCore(""));
    const keepPlace = code.placeKeeper();
    code.hide();
    keepPlace(place);
    expect(code.place).toBe(place);

    // The editor of the last document leaves the page only after the next one was opened.
    const keepOldPlace = code.placeKeeper();
    code.forgetPlace();
    keepOldPlace(place);
    expect(code.place).toBeNull();
  });
});
