import { DbTableSketchLogo } from "@/components/dbtablesketch-logo";
import {
  exportFormats,
  importFormats,
  namesInSentence,
  type ProductFormat,
} from "@/lib/landing/product-facts";

import { SectionHeading } from "./section-heading";

type FormatListCardProps = {
  /** Import lists what goes in, export what comes out; it names the list's data attributes. */
  direction: "import" | "export";
  headingId: string;
  tableName: string;
  formats: readonly ProductFormat[];
};

/**
 * The formats going one way, drawn as a table of rows. Each row carries the format's id
 * (`data-import-format` or `data-export-format`), which the landing page tests count (WS-02.3).
 */
function FormatListCard({ direction, headingId, tableName, formats }: FormatListCardProps) {
  const rowLabel = formats.length === 1 ? "row" : "rows";
  return (
    <div className="overflow-hidden rounded-lg border bg-fd-card font-mono text-sm shadow-sm">
      <h3
        id={headingId}
        className="border-b bg-blueprint-soft px-4 py-2 text-xs font-normal text-fd-foreground"
      >
        {tableName} · {formats.length} {rowLabel}
      </h3>
      <ul data-format-list={direction} aria-labelledby={headingId}>
        {formats.map((format) => (
          <li
            key={format.id}
            {...{ [`data-${direction}-format`]: format.id }}
            className="border-b px-4 py-2.5 last:border-b-0 even:bg-row-alternate"
          >
            <span className="block font-semibold text-fd-foreground">{format.name}</span>
            <span className="block font-sans text-xs text-fd-muted-foreground">
              {format.detail}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A dashed line that carries formats along: down on narrow screens, across on wide ones. */
function FormatFlowLine() {
  return (
    <div aria-hidden="true" className="flex items-center justify-center">
      <span className="format-flow-line format-flow-line-down block h-10 w-0.5 lg:hidden" />
      <span className="format-flow-line format-flow-line-across hidden h-0.5 w-full lg:block" />
    </div>
  );
}

/** What import reads into the editor and what export writes out of it, from the facts. */
export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      aria-labelledby="how-it-works-heading"
      className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-20"
    >
      <SectionHeading
        headingId="how-it-works-heading"
        query="INSERT INTO diagram SELECT * FROM your_dump;"
        title="From a dump to a diagram and back"
        description={`Bring in a SQL dump, DBML, a Rails schema.rb or a diagram you saved, edit it on the canvas, then take it out as ${namesInSentence(exportFormats)}.`}
      />
      <div className="mt-10 grid gap-0 lg:grid-cols-[minmax(0,1fr)_4rem_auto_4rem_minmax(0,1fr)] lg:items-center">
        <FormatListCard
          direction="import"
          headingId="import-formats-heading"
          tableName="import_formats"
          formats={importFormats}
        />
        <FormatFlowLine />
        <div className="blueprint-grid flex flex-col items-center gap-3 rounded-xl border-2 border-blueprint bg-fd-card px-8 py-8 text-center shadow-sm ring-4 ring-blueprint/15">
          <DbTableSketchLogo className="size-12 rounded-lg" />
          <p className="font-semibold">DBTableSketch</p>
          <p className="font-mono text-xs text-fd-muted-foreground">your diagram, in the browser</p>
        </div>
        <FormatFlowLine />
        <FormatListCard
          direction="export"
          headingId="export-formats-heading"
          tableName="export_formats"
          formats={exportFormats}
        />
      </div>
    </section>
  );
}
