import { describe, expect, test } from "vitest";

import { laserTrailLifetime, PresentationDrawing } from "./presentation-drawing.svelte.ts";

function drawPenStroke(drawing: PresentationDrawing, startX = 0) {
  drawing.startStroke("pen", { x: startX, y: 0 }, 1);
  drawing.extendStroke({ x: startX + 20, y: 0 });
  drawing.finishStroke();
}

describe("presentation drawing model", () => {
  test("a pen stroke is kept after finishStroke", () => {
    const drawing = new PresentationDrawing();
    drawPenStroke(drawing);
    expect(drawing.strokes).toHaveLength(1);
    expect(drawing.strokes[0]?.tool).toBe("pen");
    expect(drawing.draftStroke).toBeNull();
  });

  test("eraseAt removes a touched stroke and one drag is one undo step", () => {
    const drawing = new PresentationDrawing();
    drawPenStroke(drawing, 0);
    drawPenStroke(drawing, 100);
    expect(drawing.eraseAt({ x: 10, y: 0 }, 4, true)).toBe(true);
    expect(drawing.strokes).toHaveLength(1);
    expect(drawing.eraseAt({ x: 110, y: 0 }, 4, false)).toBe(true);
    expect(drawing.strokes).toHaveLength(0);
    expect(drawing.eraseAt({ x: 500, y: 500 }, 4, true)).toBe(false);
    drawing.undo();
    expect(drawing.strokes).toHaveLength(2);
  });

  test("clearAll removes every drawing and can be undone", () => {
    const drawing = new PresentationDrawing();
    drawPenStroke(drawing, 0);
    drawPenStroke(drawing, 100);
    drawing.clearAll();
    expect(drawing.strokes).toHaveLength(0);
    drawing.undo();
    expect(drawing.strokes).toHaveLength(2);
  });

  test("undo and redo step through drawing changes", () => {
    const drawing = new PresentationDrawing();
    drawPenStroke(drawing, 0);
    drawPenStroke(drawing, 100);
    drawing.undo();
    expect(drawing.strokes).toHaveLength(1);
    expect(drawing.canRedo).toBe(true);
    drawing.undo();
    expect(drawing.strokes).toHaveLength(0);
    expect(drawing.canUndo).toBe(false);
    drawing.redo();
    drawing.redo();
    expect(drawing.strokes).toHaveLength(2);
    expect(drawing.canRedo).toBe(false);
  });

  test("a click with a shape tool adds nothing", () => {
    const drawing = new PresentationDrawing();
    drawing.startStroke("box", { x: 0, y: 0 }, 1);
    drawing.finishStroke();
    expect(drawing.strokes).toHaveLength(0);
    expect(drawing.canUndo).toBe(false);
  });

  test("saveText adds a text, edits it by id and removes it when emptied", () => {
    const drawing = new PresentationDrawing();
    drawing.saveText({ point: { x: 5, y: 5 }, text: "Hello  ", size: 16 });
    expect(drawing.strokes).toHaveLength(1);
    const [created] = drawing.strokes;
    expect(created?.text).toBe("Hello");
    drawing.saveText({ strokeId: created?.id, point: { x: 5, y: 5 }, text: "Bye", size: 16 });
    expect(drawing.strokes).toHaveLength(1);
    expect(drawing.strokes[0]?.text).toBe("Bye");
    drawing.saveText({ strokeId: created?.id, point: { x: 5, y: 5 }, text: "", size: 16 });
    expect(drawing.strokes).toHaveLength(0);
  });

  test("a new empty text adds nothing", () => {
    const drawing = new PresentationDrawing();
    drawing.saveText({ point: { x: 0, y: 0 }, text: "   ", size: 16 });
    expect(drawing.strokes).toHaveLength(0);
    expect(drawing.canUndo).toBe(false);
  });

  test("fadeLaser drops trail points older than the fade time", () => {
    const drawing = new PresentationDrawing();
    drawing.moveLaser({ x: 0, y: 0 }, 0);
    drawing.moveLaser({ x: 1, y: 1 }, laserTrailLifetime - 100);
    drawing.fadeLaser(laserTrailLifetime + 50);
    expect(drawing.laserTrail).toHaveLength(1);
    drawing.fadeLaser(laserTrailLifetime * 3);
    expect(drawing.laserTrail).toHaveLength(0);
  });

  test("reset clears everything and picks the laser again", () => {
    const drawing = new PresentationDrawing();
    drawing.tool = "pen";
    drawPenStroke(drawing);
    drawing.moveLaser({ x: 0, y: 0 }, 0);
    drawing.reset();
    expect(drawing.tool).toBe("laser");
    expect(drawing.strokes).toHaveLength(0);
    expect(drawing.laserTrail).toHaveLength(0);
    expect(drawing.canUndo).toBe(false);
    expect(drawing.canRedo).toBe(false);
  });
});
