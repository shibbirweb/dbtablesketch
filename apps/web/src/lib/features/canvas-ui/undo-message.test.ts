// Where the undo message stands (SE-04.4): above the canvas controls, whatever the screen.
import { expect, test } from "vitest";

import { liftOverControls } from "./undo-message.ts";

test("SE-04.4 the undo message is raised until it clears the canvas controls", () => {
  // The controls' top is 80 pixels over the bottom, and notifications keep 24 pixels from it.
  expect(liftOverControls({ width: 1280, height: 800 }, 720)).toBe(80 + 8 - 24);
  // On a phone they keep 16.
  expect(liftOverControls({ width: 390, height: 844 }, 764)).toBe(80 + 8 - 16);
});

test("SE-04.4 without controls, or with controls below it, the message stays where it was", () => {
  expect(liftOverControls({ width: 1280, height: 800 }, undefined)).toBe(0);
  expect(liftOverControls({ width: 1280, height: 800 }, 795)).toBe(0);
});
