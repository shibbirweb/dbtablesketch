import { MousePointer2Icon } from "lucide-react";
import type { CSSProperties } from "react";

/** The word's box: wide and short, so it spans the footer at every width. */
const viewBoxWidth = 1000;
const viewBoxHeight = 122;

/**
 * The name in its three parts, each drawn its own way (app/global.css): DB in the primary-key
 * amber, Table in blueprint blue, Sketch in pencil with hatched shading.
 */
const wordmarkParts = [
  { part: "db", letters: "DB" },
  { part: "table", letters: "Table" },
  { part: "sketch", letters: "Sketch" },
] as const;

const wordmarkLetters = wordmarkParts.flatMap(({ part, letters }) =>
  [...letters].map((letter) => ({ part, letter })),
);
const corners = ["-left-1 -top-1", "-right-1 -top-1", "-left-1 -bottom-1", "-right-1 -bottom-1"];

/**
 * The name as SVG text, one tspan per letter so each can ink in after the one before
 * (--letter-index) and be drawn as its part; the classes in app/global.css draw it as an outline.
 */
function WordmarkText({ className }: { className: string }) {
  return (
    <text
      x={viewBoxWidth / 2}
      y={108}
      textAnchor="middle"
      textLength={viewBoxWidth - 40}
      lengthAdjust="spacingAndGlyphs"
      fontSize={113}
      fontWeight={400}
      className={className}
    >
      {wordmarkLetters.map(({ part, letter }, index) => (
        <tspan
          key={index}
          className={`wordmark-part-${part}`}
          style={{ "--letter-index": index } as CSSProperties}
        >
          {letter}
        </tspan>
      ))}
    </text>
  );
}

/**
 * The large DBTableSketch wordmark at the foot of the landing page, the changelog and the 404
 * page, drawn like a sketch on graph paper. At rest the name is a faint dashed construction
 * outline. On hover it plays out like the editor: a pointer drags a selection frame across the
 * word, the frame's handles and table tab appear, blueprint ink traces the letters one after
 * another, a soft fill washes in and the grid behind glows. Leaving fades back quickly. CSS only
 * (app/global.css, `.footer-wordmark`); reduced motion makes it instant. Decorative and hidden
 * from assistive technology; the footer above names the project.
 */
export function FooterWordmark() {
  return (
    <div className="wordmark-section relative overflow-hidden border-t">
      {/* The grid fades out at the bottom; the word on top stays solid. */}
      <div
        aria-hidden="true"
        className="blueprint-grid pointer-events-none absolute inset-0 [mask-image:linear-gradient(to_bottom,black_45%,transparent)]"
      />
      <div className="relative">
        <div
          aria-hidden="true"
          data-footer-wordmark=""
          className="footer-wordmark relative mx-auto w-full max-w-6xl px-6 pt-12 pb-6"
        >
          <span className="wordmark-glow pointer-events-none absolute inset-0" />
          <div className="relative">
            <span className="wordmark-selection absolute -inset-x-2 -inset-y-1">
              <span className="wordmark-frame absolute inset-0 rounded-sm border border-blueprint bg-blueprint/[0.03]" />
              <span className="wordmark-tab absolute -top-6 left-0 rounded-t-sm border border-b-0 border-blueprint bg-blueprint-soft px-2 py-0.5 font-mono text-[11px] text-blueprint">
                table: dbtablesketch
              </span>
              {corners.map((corner) => (
                <span
                  key={corner}
                  className={`wordmark-handle absolute size-2 rounded-[2px] border border-blueprint bg-fd-background ${corner}`}
                />
              ))}
              {/* Moved by transform only: the wrapper spans the frame and slides by its own size. */}
              <span className="wordmark-lasso absolute inset-0">
                <MousePointer2Icon className="absolute top-0 left-0 size-5 fill-fd-foreground text-fd-background" />
              </span>
            </span>
            <svg
              viewBox={`0 0 ${viewBoxWidth} ${viewBoxHeight}`}
              className="relative block w-full"
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                {/* Pencil hatching for the Sketch part's shading. */}
                <pattern
                  id="wordmark-hatch"
                  width="5"
                  height="5"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(45)"
                >
                  <line
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="5"
                    strokeWidth="1.6"
                    style={{ stroke: "var(--pencil)" }}
                  />
                </pattern>
              </defs>
              <WordmarkText className="wordmark-sketch" />
              <WordmarkText className="wordmark-ink" />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}
