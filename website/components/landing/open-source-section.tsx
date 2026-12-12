import { GitHubLogoIcon } from "@radix-ui/react-icons";

import { repositoryUrl } from "@/lib/community-links";

import { SectionHeading } from "./section-heading";

const projectRecord: [field: string, value: string][] = [
  ["license", "AGPL-3.0"],
  ["price", "free, every feature"],
  ["plans_and_limits", "none"],
  ["runs_on", "your browser"],
  ["source", "github.com/shibbirweb/dbtablesketch"],
];

/** The project's terms as one database record. */
export function OpenSourceSection() {
  return (
    <section
      id="open-source"
      aria-labelledby="open-source-heading"
      className="mx-auto grid w-full max-w-6xl scroll-mt-20 items-center gap-10 px-4 py-20 xl:grid-cols-2"
    >
      <div className="flex flex-col items-start gap-6">
        <SectionHeading
          headingId="open-source-heading"
          query="SELECT * FROM project WHERE name = 'dbtablesketch';"
          title="Free for everyone, every feature"
          description="Open source under the AGPL-3.0. No plans, paid tiers or limits."
        />
        <a
          href={repositoryUrl}
          className="inline-flex items-center gap-2 rounded-md border bg-fd-card px-5 py-2.5 text-sm font-medium transition-colors hover:bg-fd-accent"
        >
          <GitHubLogoIcon aria-hidden="true" className="size-4" />
          Star on GitHub
        </a>
      </div>
      <div className="overflow-hidden rounded-lg border bg-fd-card font-mono text-sm">
        <p className="border-b bg-blueprint-soft px-4 py-2 text-xs text-fd-foreground">
          project · 1 row
        </p>
        <dl>
          {projectRecord.map(([field, value]) => (
            <div
              key={field}
              className="grid border-b last:border-b-0 even:bg-row-alternate sm:grid-cols-[11rem_1fr]"
            >
              <dt className="px-4 pt-2.5 text-xs text-fd-muted-foreground sm:border-r sm:py-2.5 sm:text-sm">
                {field}
              </dt>
              <dd className="px-4 pt-0.5 pb-2.5 [overflow-wrap:anywhere] sm:py-2.5">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
