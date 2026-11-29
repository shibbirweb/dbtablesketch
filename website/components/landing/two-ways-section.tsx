import { ArrowLeftRightIcon } from "lucide-react";

import { SchemaTableCard } from "./schema-table-card";
import { SectionHeading } from "./section-heading";

/** The same table as DBML, coloured by hand: keywords, names, types and settings. */
function DbmlSample() {
  return (
    <pre className="overflow-x-auto p-5 font-mono text-[13px] leading-6">
      <code>
        <span className="text-blueprint">Table</span> users {"{"}
        {"\n"}
        {"  "}id <span className="text-fd-muted-foreground">uuid</span>{" "}
        <span className="text-key">[pk]</span>
        {"\n"}
        {"  "}email <span className="text-fd-muted-foreground">varchar</span>{" "}
        <span className="text-key">[unique]</span>
        {"\n"}
        {"  "}name <span className="text-fd-muted-foreground">varchar</span>
        {"\n"}
        {"  "}created_at <span className="text-fd-muted-foreground">timestamp</span>
        {"\n"}
        {"}"}
        {"\n\n"}
        <span className="text-blueprint">Ref</span>: diagrams.owner_id {">"} users.id
      </code>
    </pre>
  );
}

/** Canvas and code side by side: the two ways to design, kept in sync (code mode, D15). */
export function TwoWaysSection() {
  return (
    <section aria-labelledby="two-ways-heading" className="border-y bg-fd-card/50">
      <div className="mx-auto w-full max-w-6xl px-4 py-20">
        <SectionHeading
          headingId="two-ways-heading"
          query="-- two ways to design, one schema"
          title="Draw it or write it"
          description="Drag tables on the canvas, or type the schema as DBML. A change on one side shows up on the other."
        />
        <div className="mt-10 grid items-stretch gap-4 lg:grid-cols-[1fr_auto_1fr]">
          <figure className="flex flex-col overflow-hidden rounded-lg border bg-fd-background">
            <figcaption className="border-b px-4 py-2 font-mono text-xs text-fd-muted-foreground">
              canvas
            </figcaption>
            <div className="blueprint-grid flex flex-1 items-center justify-center p-8">
              <SchemaTableCard
                tableName="users"
                isSelected
                className="w-60"
                columns={[
                  { name: "id", type: "uuid", key: "primary" },
                  { name: "email", type: "varchar" },
                  { name: "name", type: "varchar" },
                  { name: "created_at", type: "timestamp" },
                ]}
              />
            </div>
          </figure>
          <div className="flex items-center justify-center text-blueprint">
            <ArrowLeftRightIcon
              aria-label="kept in sync"
              className="size-5 rotate-90 lg:rotate-0"
            />
          </div>
          <figure className="flex flex-col overflow-hidden rounded-lg border bg-fd-background">
            <figcaption className="border-b px-4 py-2 font-mono text-xs text-fd-muted-foreground">
              schema.dbml
            </figcaption>
            <DbmlSample />
          </figure>
        </div>
      </div>
    </section>
  );
}
