import { ArrowDownIcon } from "lucide-react";

import { productCounts } from "@/lib/landing/product-facts";

import { SectionHeading } from "./section-heading";

type ProductNumber = {
  /** The `data-number` value the landing page tests read (WS-02.3). */
  id: string;
  count: number;
  label: string;
  /** The section on this page that lists what the number counts. */
  listHref: string;
};

const productNumbers: ProductNumber[] = [
  {
    id: "databases",
    count: productCounts.databases,
    label: "databases",
    listHref: "#works-with",
  },
  {
    id: "import-formats",
    count: productCounts.importFormats,
    label: "import formats",
    listHref: "#how-it-works",
  },
  {
    id: "export-formats",
    count: productCounts.exportFormats,
    label: "export formats",
    listHref: "#how-it-works",
  },
];

/**
 * The counts from the facts as one query result, each a link to the section that lists what it
 * counts (WS-02.3, D3). The figures are plain text in the HTML; their short rise into view is CSS
 * (`number-figure` in app/global.css) and stays off under reduced motion.
 */
export function NumbersSection() {
  return (
    <section
      id="numbers"
      aria-labelledby="numbers-heading"
      className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-20"
    >
      <SectionHeading
        headingId="numbers-heading"
        query="SELECT list, count(*) FROM works_with GROUP BY list;"
        title="By the numbers"
        description="What DBTableSketch works with today. Each number opens the list it counts."
      />
      <div className="mt-10 overflow-hidden rounded-lg border bg-fd-card font-mono shadow-sm">
        <p className="border-b bg-blueprint-soft px-4 py-2 text-xs text-fd-foreground">
          result · {productNumbers.length} rows
        </p>
        <ul data-number-list className="grid sm:grid-cols-3">
          {productNumbers.map((productNumber) => (
            <li
              key={productNumber.id}
              className="border-b last:border-b-0 sm:border-r sm:border-b-0 sm:last:border-r-0"
            >
              <a
                href={productNumber.listHref}
                data-number={productNumber.id}
                className="group flex flex-col gap-1 px-6 py-8 transition-colors hover:bg-fd-accent"
              >
                <span
                  data-number-figure
                  className="number-figure block text-5xl font-bold text-blueprint sm:text-6xl"
                >
                  {productNumber.count}
                </span>{" "}
                <span className="block text-sm text-fd-foreground">{productNumber.label}</span>
                <span className="sr-only">, </span>
                <span className="mt-3 inline-flex items-center gap-1.5 text-xs text-fd-muted-foreground group-hover:text-fd-foreground">
                  see the list
                  <ArrowDownIcon aria-hidden="true" className="size-3" />
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
