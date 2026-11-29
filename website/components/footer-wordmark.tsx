import type { CSSProperties } from "react";

import { WordmarkSpotlight } from "./wordmark-spotlight";

/**
 * The DBTableSketch wordmark at the foot of the site, drawn with relationship lines instead of
 * a font: every letter is a thick line with chamfered corners, like the lines that join tables
 * in the editor, and some stroke ends finish with a crow's foot. A dashed relationship line
 * under the word links its three parts, DB to Table to Sketch. On hover the ink re-traces each
 * stroke in turn and the link line flows (app/global.css, `.wordmark`). Decorative and hidden
 * from assistive technology; the footer above names the project.
 */

type Point = [x: number, y: number];
type Glyph = {
  /** Width in grid units; the cap height is 10, lowercase letters start at 4. */
  width: number;
  strokes: Point[][];
  /** Stroke ends that finish with a crow's foot, and the direction the line runs into them. */
  crowsFeet?: { at: Point; direction: "down" | "up" | "left" | "right" }[];
};
type WordPart = { part: "db" | "table" | "sketch"; letters: string };

const glyphs: Record<string, Glyph> = {
  D: {
    width: 6,
    strokes: [
      [
        [0, 0],
        [4, 0],
        [6, 2],
        [6, 8],
        [4, 10],
        [0, 10],
        [0, 0],
      ],
    ],
  },
  B: {
    width: 6,
    strokes: [
      [
        [0, 10],
        [0, 0],
        [4.5, 0],
        [6, 1.5],
        [6, 3.5],
        [4.5, 5],
        [0, 5],
      ],
      [
        [4.5, 5],
        [6, 6.5],
        [6, 8.5],
        [4.5, 10],
        [0, 10],
      ],
    ],
  },
  T: {
    width: 6,
    strokes: [
      [
        [0, 0],
        [6, 0],
      ],
      [
        [3, 0],
        [3, 10],
      ],
    ],
    crowsFeet: [{ at: [3, 10], direction: "down" }],
  },
  a: {
    width: 5,
    strokes: [
      [
        [0, 4],
        [5, 4],
        [5, 10],
      ],
      [
        [5, 7],
        [1, 7],
        [0, 8],
        [0, 9],
        [1, 10],
        [5, 10],
      ],
    ],
  },
  b: {
    width: 5,
    strokes: [
      [
        [0, 0],
        [0, 10],
        [4, 10],
        [5, 9],
        [5, 5],
        [4, 4],
        [0, 4],
      ],
    ],
  },
  l: {
    width: 0,
    strokes: [
      [
        [0, 0],
        [0, 10],
      ],
    ],
    crowsFeet: [{ at: [0, 10], direction: "down" }],
  },
  e: {
    width: 5,
    strokes: [
      [
        [0, 7],
        [5, 7],
        [5, 5],
        [4, 4],
        [1, 4],
        [0, 5],
        [0, 9],
        [1, 10],
        [5, 10],
      ],
    ],
  },
  S: {
    width: 6,
    strokes: [
      [
        [6, 1.5],
        [4.5, 0],
        [1.5, 0],
        [0, 1.5],
        [0, 3.5],
        [1.5, 5],
        [4.5, 5],
        [6, 6.5],
        [6, 8.5],
        [4.5, 10],
        [1.5, 10],
        [0, 8.5],
      ],
    ],
  },
  k: {
    width: 5,
    strokes: [
      [
        [0, 0],
        [0, 10],
      ],
      [
        [0, 7],
        [2, 7],
        [5, 4],
      ],
      [
        [2, 7],
        [5, 10],
      ],
    ],
  },
  t: {
    width: 4,
    strokes: [
      [
        [1.5, 1],
        [1.5, 9],
        [2.5, 10],
        [4, 10],
      ],
      [
        [0, 4],
        [4, 4],
      ],
    ],
  },
  c: {
    width: 5,
    strokes: [
      [
        [5, 4],
        [1, 4],
        [0, 5],
        [0, 9],
        [1, 10],
        [5, 10],
      ],
    ],
  },
  h: {
    width: 5,
    strokes: [
      [
        [0, 0],
        [0, 10],
      ],
      [
        [0, 4],
        [4, 4],
        [5, 5],
        [5, 10],
      ],
    ],
    crowsFeet: [{ at: [5, 10], direction: "down" }],
  },
};

const wordParts: WordPart[] = [
  { part: "db", letters: "DB" },
  { part: "table", letters: "Table" },
  { part: "sketch", letters: "Sketch" },
];

/** Grid unit in viewBox pixels, the gap between letters and between word parts. */
const unit = 10;
const letterGap = 2.6;
const partGap = 1.4;
const margin = 2;
const linkDrop = 3;

function pointsToPath(points: Point[], originX: number): string {
  return points
    .map(
      ([x, y], index) => `${index === 0 ? "M" : "L"}${(originX + x) * unit} ${(margin + y) * unit}`,
    )
    .join(" ");
}

function crowsFootPath(
  at: Point,
  direction: "down" | "up" | "left" | "right",
  originX: number,
): string {
  const [x, y] = [(originX + at[0]) * unit, (margin + at[1]) * unit];
  const spread = unit * 0.9;
  if (direction === "down" || direction === "up") {
    const sign = direction === "down" ? 1 : -1;
    const tipY = y - spread * 1.4 * sign;
    return `M${x} ${tipY} L${x - spread} ${y} M${x} ${tipY} L${x + spread} ${y}`;
  }
  const sign = direction === "right" ? 1 : -1;
  const tipX = x - spread * 1.4 * sign;
  return `M${tipX} ${y} L${x} ${y - spread} M${tipX} ${y} L${x} ${y + spread}`;
}

type DrawnStroke = { part: WordPart["part"]; path: string; order: number };

function layOutWordmark() {
  const strokes: DrawnStroke[] = [];
  const partCentres: { part: WordPart["part"]; left: number; right: number }[] = [];
  let cursorX = margin;
  let order = 0;
  for (const { part, letters } of wordParts) {
    const partLeft = cursorX;
    for (const letter of letters) {
      const glyph = glyphs[letter];
      if (!glyph) {
        continue;
      }
      for (const points of glyph.strokes) {
        strokes.push({ part, path: pointsToPath(points, cursorX), order: order++ });
      }
      for (const crowsFoot of glyph.crowsFeet ?? []) {
        strokes.push({
          part,
          path: crowsFootPath(crowsFoot.at, crowsFoot.direction, cursorX),
          order: order++,
        });
      }
      cursorX += glyph.width + letterGap;
    }
    partCentres.push({ part, left: partLeft, right: cursorX - letterGap });
    cursorX += partGap;
  }
  const width = (cursorX - letterGap - partGap + margin) * unit;
  const height = (margin + 10 + linkDrop + 2) * unit;
  return { strokes, partCentres, width, height };
}

const wordmark = layOutWordmark();
const linkY = (margin + 10 + linkDrop) * unit;

/** The relationship line under the word: from the middle of each part down, across and up. */
const linkPath = wordmark.partCentres
  .map(({ left, right }) => ((left + right) / 2) * unit)
  .map((centreX, index, centres) => {
    const next = centres[index + 1];
    if (next === undefined) {
      return "";
    }
    const startY = (margin + 10 + 1.2) * unit;
    return `M${centreX} ${startY} V${linkY - unit} Q${centreX} ${linkY} ${centreX + unit} ${linkY} H${next - unit} Q${next} ${linkY} ${next} ${linkY - unit} V${startY}`;
  })
  .join(" ");

function WordmarkStrokes({ className }: { className: string }) {
  return (
    <g className={className}>
      {wordmark.strokes.map(({ part, path, order }) => (
        <path key={order} d={path} className={`wordmark-part-${part}`} />
      ))}
    </g>
  );
}

/** The word's box inside the footer; the spotlight copy uses the same box so they line up. */
const wordmarkBoxClassName = "mx-auto w-full max-w-6xl px-6 pt-14 pb-8";

export function FooterWordmark() {
  const viewBox = `0 0 ${wordmark.width} ${wordmark.height}`;
  return (
    <WordmarkSpotlight>
      <div
        aria-hidden="true"
        className="blueprint-grid pointer-events-none absolute inset-0 [mask-image:linear-gradient(to_bottom,black_40%,transparent)]"
      />
      {/* After the drawing, the grid and the strokes near the pointer light up. */}
      <div
        aria-hidden="true"
        className="wordmark-lit wordmark-lit-grid pointer-events-none absolute inset-0"
      />
      <div aria-hidden="true" className={`relative ${wordmarkBoxClassName}`}>
        <svg
          viewBox={viewBox}
          className="block w-full"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path d={linkPath} className="wordmark-link" />
          <WordmarkStrokes className="wordmark-rest" />
          <g className="wordmark-ink">
            {wordmark.strokes.map(({ part, path, order }) => (
              <path
                key={order}
                d={path}
                pathLength={1}
                className={`wordmark-part-${part}`}
                style={{ "--stroke-order": order } as CSSProperties}
              />
            ))}
          </g>
        </svg>
      </div>
      <div aria-hidden="true" className="wordmark-lit pointer-events-none absolute inset-0">
        <div className={wordmarkBoxClassName}>
          <svg
            viewBox={viewBox}
            className="block w-full"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
            xmlns="http://www.w3.org/2000/svg"
          >
            <WordmarkStrokes className="wordmark-lit-strokes" />
          </svg>
        </div>
      </div>
    </WordmarkSpotlight>
  );
}
