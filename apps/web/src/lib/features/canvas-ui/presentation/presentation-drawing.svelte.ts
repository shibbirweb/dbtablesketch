// Presentation mode's drawings (feature 5): pen and highlighter strokes, arrows and boxes drawn
// over the diagram in diagram coordinates, so they move and zoom with the canvas. They have their
// own undo, separate from the diagram's, are never saved, and are gone when presenting ends. The
// laser pointer leaves only a short fading trail.

export type PresentationTool =
  "pan" | "pen" | "highlighter" | "laser" | "arrow" | "box" | "text" | "eraser";
export type DrawingColorName = "red" | "blue" | "green" | "amber" | "ink";
export type StrokeSize = "thin" | "medium" | "thick";

export type Point = { x: number; y: number };

export type DrawingStroke = {
  id: string;
  tool: "pen" | "highlighter" | "arrow" | "box" | "text";
  color: DrawingColorName;
  /**
   * In diagram units, so a stroke keeps its size relative to the tables when zooming. For text,
   * the font size.
   */
  width: number;
  /** For text, one point: the top-left corner of the first line. */
  points: Point[];
  /** What a text says; lines are separated by new lines. */
  text?: string;
};

export const drawingColorNames: DrawingColorName[] = ["red", "blue", "green", "amber", "ink"];
export const strokeSizes: StrokeSize[] = ["thin", "medium", "thick"];

/** The drawing colors as theme tokens, shared by the layer, the bar, the text box and both canvases. */
export const drawingColorTokens: Record<DrawingColorName, string> = {
  red: "var(--table-rose)",
  blue: "var(--table-blue)",
  green: "var(--table-green)",
  amber: "var(--table-amber)",
  ink: "var(--foreground)",
};

/** A text being typed with the Text tool: a new one at a point, or an existing one (`strokeId`). */
export type TextDraft = {
  strokeId?: string;
  point: Point;
  text: string;
  size: number;
  color: DrawingColorName;
};

/** Stroke widths on screen, in pixels; the highlighter is four times as wide. */
const strokeSizePixels: Record<StrokeSize, number> = { thin: 2, medium: 4, thick: 8 };
/** Text sizes on screen, in pixels. */
const textSizePixels: Record<StrokeSize, number> = { thin: 16, medium: 24, thick: 36 };
/** Line height and average character width of drawn text, as parts of its font size. */
export const textLineHeight = 1.25;
const textCharacterWidth = 0.58;
/** How long the laser's trail lasts, in milliseconds. */
export const laserTrailLifetime = 600;

let nextStrokeNumber = 1;

/** The distance from a point to a segment. */
function distanceToSegment(point: Point, start: Point, end: Point): number {
  const lengthSquared = (end.x - start.x) ** 2 + (end.y - start.y) ** 2;
  if (lengthSquared === 0) {
    return Math.hypot(point.x - start.x, point.y - start.y);
  }
  const along = Math.max(
    0,
    Math.min(
      1,
      ((point.x - start.x) * (end.x - start.x) + (point.y - start.y) * (end.y - start.y)) /
        lengthSquared,
    ),
  );
  return Math.hypot(
    point.x - (start.x + along * (end.x - start.x)),
    point.y - (start.y + along * (end.y - start.y)),
  );
}

/** The box a text takes, estimated from its longest line and its number of lines. */
export function textBounds(stroke: DrawingStroke): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const [anchor] = stroke.points;
  const lines = (stroke.text ?? "").split("\n");
  const longestLine = Math.max(1, ...lines.map((line) => line.length));
  return {
    x: anchor?.x ?? 0,
    y: anchor?.y ?? 0,
    width: longestLine * stroke.width * textCharacterWidth,
    height: lines.length * stroke.width * textLineHeight,
  };
}

/** The segments a stroke is drawn with: a box has four sides. */
function strokeSegments(stroke: DrawingStroke): [Point, Point][] {
  const [first, second] = stroke.points;
  if (stroke.tool === "text") {
    const bounds = textBounds(stroke);
    const corners = [
      { x: bounds.x, y: bounds.y },
      { x: bounds.x + bounds.width, y: bounds.y },
      { x: bounds.x + bounds.width, y: bounds.y + bounds.height },
      { x: bounds.x, y: bounds.y + bounds.height },
    ];
    // Its diagonals and edges, so the eraser anywhere over the text reaches it.
    return [
      [corners[0] ?? first ?? bounds, corners[2] ?? bounds],
      [corners[1] ?? bounds, corners[3] ?? bounds],
      ...corners.map((corner, index): [Point, Point] => [
        corner,
        corners[(index + 1) % 4] ?? corner,
      ]),
    ];
  }
  if (stroke.tool === "box" && first && second) {
    const corners = [
      first,
      { x: second.x, y: first.y },
      second,
      { x: first.x, y: second.y },
      first,
    ];
    return corners.slice(1).map((corner, index) => [corners[index] ?? corner, corner]);
  }
  if (stroke.points.length === 1 && first) {
    return [[first, first]];
  }
  return stroke.points.slice(1).map((point, index) => [stroke.points[index] ?? point, point]);
}

export class PresentationDrawing {
  /** The laser pointer is the tool presenting starts with (owner, 2026-12-02). */
  tool = $state<PresentationTool>("laser");
  color = $state<DrawingColorName>("red");
  size = $state<StrokeSize>("medium");
  strokes = $state<DrawingStroke[]>([]);
  /** The stroke being drawn, shown before it is added. */
  draftStroke = $state<DrawingStroke | null>(null);
  /** The laser's recent points with the time they were reached. */
  laserTrail = $state<(Point & { time: number })[]>([]);

  private undoStack = $state<DrawingStroke[][]>([]);
  private redoStack = $state<DrawingStroke[][]>([]);
  canUndo = $derived(this.undoStack.length > 0);
  canRedo = $derived(this.redoStack.length > 0);

  /** The width a new stroke gets in diagram units at this zoom. */
  strokeWidth(tool: DrawingStroke["tool"], zoom: number): number {
    const pixels = strokeSizePixels[this.size] * (tool === "highlighter" ? 4 : 1);
    return pixels / zoom;
  }

  private record() {
    this.undoStack = [...this.undoStack, $state.snapshot(this.strokes) as DrawingStroke[]];
    this.redoStack = [];
  }

  startStroke(tool: DrawingStroke["tool"], point: Point, zoom: number) {
    this.draftStroke = {
      id: `stroke-${nextStrokeNumber++}`,
      tool,
      color: this.color,
      width: this.strokeWidth(tool, zoom),
      points: [point],
    };
  }

  /** Pen and highlighter add points; an arrow or box keeps its start and moves its end. */
  extendStroke(point: Point) {
    const stroke = this.draftStroke;
    if (!stroke) {
      return;
    }
    const [start] = stroke.points;
    if ((stroke.tool === "arrow" || stroke.tool === "box") && start) {
      stroke.points = [start, point];
      return;
    }
    const last = stroke.points.at(-1);
    if (!last || Math.hypot(point.x - last.x, point.y - last.y) > 0.5) {
      stroke.points.push(point);
    }
  }

  /** Adds the drawn stroke as one drawing undo step; a click with a shape tool adds nothing. */
  finishStroke() {
    const stroke = this.draftStroke;
    this.draftStroke = null;
    if (!stroke) {
      return;
    }
    const [start, end] = stroke.points;
    const isShape = stroke.tool === "arrow" || stroke.tool === "box";
    if (isShape && (!start || !end || Math.hypot(end.x - start.x, end.y - start.y) < 4)) {
      return;
    }
    this.record();
    this.strokes = [...this.strokes, $state.snapshot(stroke) as DrawingStroke];
  }

  /**
   * Erases every stroke within `reach` of the point. An eraser drag is one undo step: the first
   * erase of a drag records it (`isNewGesture`).
   */
  eraseAt(point: Point, reach: number, isNewGesture: boolean): boolean {
    const touched = this.strokes.filter((stroke) =>
      strokeSegments(stroke).some(
        ([start, end]) => distanceToSegment(point, start, end) <= reach + stroke.width / 2,
      ),
    );
    if (touched.length === 0) {
      return false;
    }
    if (isNewGesture) {
      this.record();
    }
    this.strokes = this.strokes.filter((stroke) => !touched.includes(stroke));
    return true;
  }

  /** The text size a new text gets in diagram units at this zoom. */
  textSize(zoom: number): number {
    return textSizePixels[this.size] / zoom;
  }

  /** The topmost text whose box holds the point, for editing it. */
  textAt(point: Point): DrawingStroke | undefined {
    return [...this.strokes].reverse().find((stroke) => {
      if (stroke.tool !== "text") {
        return false;
      }
      const bounds = textBounds(stroke);
      return (
        point.x >= bounds.x &&
        point.x <= bounds.x + bounds.width &&
        point.y >= bounds.y &&
        point.y <= bounds.y + bounds.height
      );
    });
  }

  /**
   * Finishes a text, as one drawing undo step: a new one is added, an edited one changes, and an
   * edited one left empty is removed. A new empty text adds nothing.
   */
  saveText(draft: { strokeId?: string; point: Point; text: string; size: number }) {
    const text = draft.text.replace(/\s+$/, "");
    const existing = draft.strokeId
      ? this.strokes.find((stroke) => stroke.id === draft.strokeId)
      : undefined;
    if (existing) {
      if (existing.text === text) {
        return;
      }
      this.record();
      this.strokes =
        text === ""
          ? this.strokes.filter((stroke) => stroke.id !== existing.id)
          : this.strokes.map((stroke) =>
              stroke.id === existing.id ? { ...stroke, text } : stroke,
            );
      return;
    }
    if (text === "") {
      return;
    }
    this.record();
    this.strokes = [
      ...this.strokes,
      {
        id: `stroke-${nextStrokeNumber++}`,
        tool: "text",
        color: this.color,
        width: draft.size,
        points: [draft.point],
        text,
      },
    ];
  }

  clearAll() {
    if (this.strokes.length === 0) {
      return;
    }
    this.record();
    this.strokes = [];
  }

  undo() {
    const previous = this.undoStack.at(-1);
    if (!previous) {
      return;
    }
    this.undoStack = this.undoStack.slice(0, -1);
    this.redoStack = [...this.redoStack, $state.snapshot(this.strokes) as DrawingStroke[]];
    this.strokes = previous;
  }

  redo() {
    const next = this.redoStack.at(-1);
    if (!next) {
      return;
    }
    this.redoStack = this.redoStack.slice(0, -1);
    this.undoStack = [...this.undoStack, $state.snapshot(this.strokes) as DrawingStroke[]];
    this.strokes = next;
  }

  /** The laser's trail: the new point, and only the points still within its lifetime. */
  moveLaser(point: Point, time: number) {
    this.laserTrail = [
      ...this.laserTrail.filter((trailPoint) => time - trailPoint.time < laserTrailLifetime),
      { ...point, time },
    ];
  }

  fadeLaser(time: number) {
    if (this.laserTrail.length > 0) {
      this.laserTrail = this.laserTrail.filter(
        (trailPoint) => time - trailPoint.time < laserTrailLifetime,
      );
    }
  }

  /** Presenting ended: every drawing and its history go, and the laser is picked again. */
  reset() {
    this.tool = "laser";
    this.strokes = [];
    this.draftStroke = null;
    this.laserTrail = [];
    this.undoStack = [];
    this.redoStack = [];
  }
}
