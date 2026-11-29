/** The word's box: wide and short, so it spans the footer at every width. */
const viewBoxWidth = 1000;
const viewBoxHeight = 150;

const corners = ["-left-1 -top-1", "-right-1 -top-1", "-left-1 -bottom-1", "-right-1 -bottom-1"];

/** The name as SVG text; the classes in app/global.css draw it as an outline. */
function WordmarkText({ className }: { className: string }) {
  return (
    <text
      x={viewBoxWidth / 2}
      y={118}
      textAnchor="middle"
      textLength={viewBoxWidth - 40}
      lengthAdjust="spacingAndGlyphs"
      fontSize={146}
      fontWeight={700}
      className={className}
    >
      DBTableSketch
    </text>
  );
}

/**
 * The large DBTableSketch wordmark at the foot of the landing page, the changelog and the 404
 * page, drawn like a sketch on graph paper. At rest the name is a faint dashed construction
 * outline; on hover blueprint ink slowly traces each letter, a soft fill washes in, and a
 * selection frame with handles and a table tab appears, the way the editor shows a selected
 * table. CSS only (app/global.css, `.footer-wordmark`); reduced motion makes it instant.
 * Decorative and hidden from assistive technology; the footer above names the project.
 */
export function FooterWordmark() {
  return (
    <div className="overflow-hidden border-t">
      <div className="blueprint-grid [mask-image:linear-gradient(to_bottom,black_55%,transparent)]">
        <div
          aria-hidden="true"
          data-footer-wordmark=""
          className="footer-wordmark group relative mx-auto w-full max-w-6xl px-6 pt-12 pb-6"
        >
          <div className="relative">
            <span className="wordmark-selection absolute -inset-x-2 -inset-y-1 rounded-sm border border-blueprint">
              <span className="absolute -top-6 left-0 rounded-t-sm border border-b-0 border-blueprint bg-blueprint-soft px-2 py-0.5 font-mono text-[11px] text-blueprint">
                table: dbtablesketch
              </span>
              {corners.map((corner) => (
                <span
                  key={corner}
                  className={`absolute size-2 rounded-[2px] border border-blueprint bg-fd-background ${corner}`}
                />
              ))}
            </span>
            <svg
              viewBox={`0 0 ${viewBoxWidth} ${viewBoxHeight}`}
              className="relative block w-full"
              xmlns="http://www.w3.org/2000/svg"
            >
              <WordmarkText className="wordmark-sketch" />
              <WordmarkText className="wordmark-ink" />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}
