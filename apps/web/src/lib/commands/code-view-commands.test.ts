import { describe, expect, test, vi } from "vitest";

import { createCodeViewCommands } from "./code-view-commands.ts";

describe("the view commands", () => {
  test("CM-02.3 the three views are listed, the shown one checked, and each shows its view", () => {
    const setView = vi.fn();
    const commands = createCodeViewCommands({
      view: "code",
      shownView: "code",
      isSplitOffered: true,
      setView,
    });
    expect(commands.map((command) => [command.label, command.isChecked?.()])).toEqual([
      ["Canvas view", false],
      ["Code view", true],
      ["Split view", false],
    ]);
    commands[2]!.run?.();
    expect(setView).toHaveBeenCalledWith("split");
  });

  test("CM-02.3 a phone is not offered Split", () => {
    const commands = createCodeViewCommands({
      view: "split",
      shownView: "canvas",
      isSplitOffered: false,
      setView: () => {},
    });
    expect(commands.map((command) => command.isAvailable?.())).toEqual([true, true, false]);
  });
});
