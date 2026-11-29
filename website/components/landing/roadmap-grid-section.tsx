import {
  CodeIcon,
  FileInputIcon,
  GaugeIcon,
  MousePointer2Icon,
  ServerIcon,
  UsersIcon,
} from "lucide-react";
import type { ComponentType, SVGProps } from "react";

import { SectionHeading } from "./section-heading";

type RoadmapRow = {
  feature: string;
  description: string;
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
};

/** The first features on the roadmap (docs/plans/03-feature-scope.md); none has shipped yet. */
const roadmapRows: RoadmapRow[] = [
  {
    feature: "Canvas editor",
    description:
      "Draw tables, columns and relationships, move and group them, with undo for every change.",
    Icon: MousePointer2Icon,
  },
  {
    feature: "Code mode",
    description:
      "Write the schema as DBML next to the canvas; edit either one and the other follows.",
    Icon: CodeIcon,
  },
  {
    feature: "Import and export",
    description:
      "SQL from MySQL, MariaDB, PostgreSQL, SQL Server and SQLite in; SQL, migrations and images out.",
    Icon: FileInputIcon,
  },
  {
    feature: "Browser or server",
    description:
      "Use the app here with diagrams kept in your browser, or self-host one binary or Docker image.",
    Icon: ServerIcon,
  },
  {
    feature: "Teams and real time",
    description: "In server mode: accounts, teams, sharing and editing one diagram together.",
    Icon: UsersIcon,
  },
  {
    feature: "Large schemas",
    description: "A Rust core compiled to WebAssembly keeps thousands of tables responsive.",
    Icon: GaugeIcon,
  },
];

/** The roadmap as a table view, the way the app's users look at their own data. */
export function RoadmapGridSection() {
  return (
    <section aria-labelledby="roadmap-heading" className="mx-auto w-full max-w-6xl px-4 py-20">
      <SectionHeading
        headingId="roadmap-heading"
        query="SELECT * FROM roadmap;"
        title="Everything to design a schema"
        description="DBTableSketch is being built in the open. These are the first features on its roadmap."
      />
      <div className="mt-10 overflow-x-auto rounded-lg border bg-fd-card">
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">The first features on the roadmap and their status</caption>
          <thead className="bg-blueprint-soft font-mono text-xs text-fd-foreground">
            <tr>
              <th
                scope="col"
                className="hidden w-12 border-r px-4 py-2.5 font-medium sm:table-cell"
              >
                #
              </th>
              <th scope="col" className="border-r px-4 py-2.5 font-medium sm:w-52">
                feature
              </th>
              <th scope="col" className="hidden border-r px-4 py-2.5 font-medium sm:table-cell">
                description
              </th>
              <th scope="col" className="hidden w-28 px-4 py-2.5 font-medium sm:table-cell">
                status
              </th>
            </tr>
          </thead>
          <tbody>
            {roadmapRows.map(({ feature, description, Icon }, index) => (
              <tr key={feature} className="border-t even:bg-row-alternate">
                <td className="hidden border-r px-4 py-3 font-mono text-xs text-fd-muted-foreground sm:table-cell">
                  {index + 1}
                </td>
                <th scope="row" className="border-r px-4 py-3 font-medium">
                  <span className="flex items-center gap-2">
                    <Icon aria-hidden="true" className="size-4 shrink-0 text-blueprint" />
                    {feature}
                    <span className="ml-auto rounded border px-2 py-0.5 font-mono text-xs font-normal text-fd-muted-foreground sm:hidden">
                      planned
                    </span>
                  </span>
                  {/* On narrow screens the description sits under the name instead of in a column. */}
                  <span className="mt-1 block font-normal text-fd-muted-foreground sm:hidden">
                    {description}
                  </span>
                </th>
                <td className="hidden border-r px-4 py-3 text-fd-muted-foreground sm:table-cell">
                  {description}
                </td>
                <td className="hidden px-4 py-3 sm:table-cell">
                  <span className="rounded border px-2 py-0.5 font-mono text-xs text-fd-muted-foreground">
                    planned
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
