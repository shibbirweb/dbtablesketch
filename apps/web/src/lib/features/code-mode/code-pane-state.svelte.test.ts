import { describe, expect, test, vi } from "vitest";

import { CodePaneState, type EditorPlace } from "./code-pane-state.svelte.ts";

const place = { state: {}, scroll: {} } as EditorPlace;

describe("the code pane's state", () => {
  test("CM-01.1 showing reads the text and hiding releases it", async () => {
    const release = vi.fn();
    const code = new CodePaneState({ read: async () => "Table a {\n}\n", release });
    await code.show();
    expect(code.text).toBe("Table a {\n}\n");
    code.hide();
    expect(code.text).toBeNull();
    expect(release).toHaveBeenCalledOnce();
  });

  test("a text that comes after the pane was hidden is dropped", async () => {
    let answer: (text: string) => void = () => {};
    const code = new CodePaneState({
      read: () => new Promise((resolve) => (answer = resolve)),
      release: () => {},
    });
    const showing = code.show();
    code.hide();
    answer("Table a {\n}\n");
    await showing;
    expect(code.text).toBeNull();
  });

  test("a reading that fails says why, and trying again clears it", async () => {
    const read = vi.fn(async () => "").mockRejectedValueOnce(new Error("No diagram is open"));
    const code = new CodePaneState({ read, release: () => {} });
    await code.show();
    expect(code.problem).toBe("No diagram is open");
    await code.show();
    expect(code.problem).toBeNull();
    expect(code.text).toBe("");
  });

  test("CM-01.3 the editor's place is kept while it is hidden, and not for another document", async () => {
    const code = new CodePaneState({ read: async () => "", release: () => {} });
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
