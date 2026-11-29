"use client";

import { type PointerEvent, useRef } from "react";

/** The word's box: wide and short, so it spans the footer at every width. */
const viewBoxWidth = 1000;
const viewBoxHeight = 132;

/**
 * The word drawn with a fill of small table cells, so it reads as a data grid.
 * `cellsId` keeps each layer's pattern apart.
 */
function WordmarkLayer({ cellsId, className }: { cellsId: string; className: string }) {
  return (
    <svg
      viewBox={`0 0 ${viewBoxWidth} ${viewBoxHeight}`}
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <pattern id={cellsId} width="9" height="9" patternUnits="userSpaceOnUse">
          <rect x="1" y="1" width="7" height="7" rx="1.2" fill="currentColor" />
        </pattern>
      </defs>
      <text
        x={viewBoxWidth / 2}
        y={114}
        textAnchor="middle"
        textLength={viewBoxWidth - 16}
        lengthAdjust="spacingAndGlyphs"
        fontSize={146}
        fontWeight={700}
        fill={`url(#${cellsId})`}
        style={{ fontFamily: "var(--font-display)" }}
      >
        DBTableSketch
      </text>
    </svg>
  );
}

/**
 * The large DBTableSketch wordmark at the foot of the landing page, the changelog and the 404
 * page: the name built from table cells, faint at rest, with the cells near the pointer
 * lit in blueprint blue. Pointer moves only update CSS variables, never React state.
 * Decorative and hidden from assistive technology; the footer above names the project.
 */
export function FooterWordmark() {
  const wordmarkRef = useRef<HTMLDivElement>(null);

  function moveSpotlight(event: PointerEvent<HTMLDivElement>) {
    const wordmark = wordmarkRef.current;
    if (!wordmark) {
      return;
    }
    const box = wordmark.getBoundingClientRect();
    wordmark.style.setProperty("--pointer-x", `${event.clientX - box.left}px`);
    wordmark.style.setProperty("--pointer-y", `${event.clientY - box.top}px`);
    wordmark.style.setProperty("--spotlight-opacity", "1");
  }

  function hideSpotlight() {
    wordmarkRef.current?.style.setProperty("--spotlight-opacity", "0");
  }

  return (
    <div className="overflow-hidden">
      <div
        ref={wordmarkRef}
        aria-hidden="true"
        data-footer-wordmark=""
        onPointerMove={moveSpotlight}
        onPointerLeave={hideSpotlight}
        className="relative mx-auto w-full max-w-6xl px-4 pt-4 [--pointer-x:50%] [--pointer-y:50%] [--spotlight-opacity:0] [mask-image:linear-gradient(to_bottom,black_70%,transparent)]"
      >
        <WordmarkLayer cellsId="wordmark-cells-rest" className="w-full text-grid-line-strong" />
        <div className="pointer-events-none absolute inset-0 px-4 pt-4 opacity-(--spotlight-opacity) transition-opacity duration-300 [mask-image:radial-gradient(circle_220px_at_var(--pointer-x)_var(--pointer-y),black,transparent)]">
          <WordmarkLayer cellsId="wordmark-cells-lit" className="w-full text-blueprint" />
        </div>
      </div>
    </div>
  );
}
