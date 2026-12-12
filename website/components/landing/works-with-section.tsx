import { DatabaseIcon, FileIcon } from "lucide-react";
import type { ReactNode } from "react";

import {
  exportFormats,
  hostedDatabases,
  importFormats,
  supportedDatabases,
} from "@/lib/landing/product-facts";
import { cn } from "@/lib/utils";

import { SectionHeading } from "./section-heading";

/** Every file format name the editor reads or writes, each once, imports first. */
function fileFormatNames(): string[] {
  return [...new Set([...importFormats, ...exportFormats].map((format) => format.name))];
}

const badgeClassName =
  "inline-flex items-center gap-2 rounded-md border bg-fd-card font-mono text-fd-foreground shadow-sm";

/** A group of text badges under a SQL comment that names it. */
function BadgeGroup({
  caption,
  captionId,
  children,
}: {
  caption: string;
  captionId: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3">
      <p id={captionId} className="font-mono text-xs text-fd-muted-foreground">
        -- {caption}
      </p>
      {children}
    </div>
  );
}

/**
 * The databases and formats the editor works with today, as text badges with no logos (07-site.md,
 * Works with). Static and wrapped, so each name is read once and the lists count true (WS-02.3).
 */
export function WorksWithSection() {
  return (
    <section
      id="works-with"
      aria-labelledby="works-with-heading"
      className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-20"
    >
      <SectionHeading
        headingId="works-with-heading"
        query="SELECT name FROM databases;"
        title="Works with"
        description="The databases whose schemas DBTableSketch imports and exports today, and the files it reads and writes."
      />
      <div className="mt-10 flex flex-col gap-8">
        <BadgeGroup caption="databases" captionId="works-with-databases">
          <ul
            data-database-list
            aria-labelledby="works-with-databases"
            className="flex flex-wrap gap-3"
          >
            {supportedDatabases.map((database) => (
              <li
                key={database.id}
                data-database={database.id}
                className={cn(badgeClassName, "px-4 py-2.5 text-base font-semibold")}
              >
                <DatabaseIcon aria-hidden="true" className="size-4 text-blueprint" />
                {database.name}
              </li>
            ))}
          </ul>
        </BadgeGroup>
        <BadgeGroup
          caption="schema dumps from hosted databases"
          captionId="works-with-hosted-databases"
        >
          <ul aria-labelledby="works-with-hosted-databases" className="flex flex-wrap gap-2">
            {hostedDatabases.map((hostedDatabase) => (
              <li key={hostedDatabase} className={cn(badgeClassName, "px-3 py-1.5 text-sm")}>
                {hostedDatabase}
              </li>
            ))}
          </ul>
        </BadgeGroup>
        <BadgeGroup caption="file formats" captionId="works-with-file-formats">
          <ul aria-labelledby="works-with-file-formats" className="flex flex-wrap gap-2">
            {fileFormatNames().map((formatName) => (
              <li key={formatName} className={cn(badgeClassName, "px-3 py-1.5 text-sm")}>
                <FileIcon aria-hidden="true" className="size-3.5 text-fd-muted-foreground" />
                {formatName}
              </li>
            ))}
          </ul>
        </BadgeGroup>
      </div>
    </section>
  );
}
