import { namesInSentence, sqlImportDatabases } from "@/lib/landing/product-facts";

import { SchemaTableCard } from "./schema-table-card";
import { SectionHeading } from "./section-heading";

/** A short SQL dump, coloured by hand: keywords in blue, types muted, constraints amber. */
function SqlDumpSample() {
  const keyword = (text: string) => <span className="text-blueprint">{text}</span>;
  const columnType = (text: string) => <span className="text-fd-muted-foreground">{text}</span>;
  const constraint = (text: string) => <span className="text-key">{text}</span>;
  return (
    <pre className="flex-1 p-5 whitespace-pre-wrap font-mono text-[13px] leading-6">
      <code>
        {keyword("CREATE TABLE")} users ({"\n"}
        {"  "}id {columnType("bigint")} {constraint("PRIMARY KEY")},{"\n"}
        {"  "}email {columnType("varchar(255)")} {constraint("UNIQUE")}
        {"\n"});
        {"\n\n"}
        {keyword("CREATE TABLE")} orders ({"\n"}
        {"  "}id {columnType("bigint")} {constraint("PRIMARY KEY")},{"\n"}
        {"  "}user_id {columnType("bigint")} {keyword("REFERENCES")} users (id),
        {"\n"}
        {"  "}total {columnType("decimal(10, 2)")}
        {"\n"});
      </code>
    </pre>
  );
}

/** The two ways to start a diagram today: draw it on the canvas, or import a file. */
export function TwoWaysSection() {
  return (
    <section
      id="two-ways"
      aria-labelledby="two-ways-heading"
      className="scroll-mt-20 border-y bg-fd-card/50"
    >
      <div className="mx-auto w-full max-w-6xl px-4 py-20">
        <SectionHeading
          headingId="two-ways-heading"
          query="-- two ways to start, one diagram"
          title="Draw it or import it"
          description="Draw tables and relationships on the canvas, or paste or drop a SQL dump, DBML or a Rails schema.rb, or fetch one from a public GitHub repository: its tables and relationships land on the canvas, ready to edit, and one undo takes the whole import back."
        />
        <div className="mt-10 grid items-stretch gap-4 lg:grid-cols-[1fr_auto_1fr]">
          <figure
            data-two-ways="canvas"
            className="flex flex-col overflow-hidden rounded-lg border bg-fd-background"
          >
            <figcaption className="border-b px-4 py-2 font-mono text-xs text-fd-muted-foreground">
              canvas
            </figcaption>
            <div className="blueprint-grid flex flex-1 flex-col items-center justify-center p-8 sm:flex-row">
              <SchemaTableCard
                tableName="users"
                className="w-44"
                columns={[
                  { name: "id", type: "bigint", key: "primary" },
                  { name: "email", type: "varchar" },
                ]}
              />
              <span aria-hidden="true" className="block h-8 w-px bg-blueprint sm:h-px sm:w-10" />
              <SchemaTableCard
                tableName="orders"
                isSelected
                className="w-44"
                columns={[
                  { name: "id", type: "bigint", key: "primary" },
                  { name: "user_id", type: "bigint", key: "foreign" },
                  { name: "total", type: "decimal" },
                ]}
              />
            </div>
          </figure>
          <div className="flex items-center justify-center font-mono text-sm text-fd-muted-foreground">
            or
          </div>
          <figure
            data-two-ways="sql-dump"
            className="flex flex-col overflow-hidden rounded-lg border bg-fd-background"
          >
            <figcaption className="border-b px-4 py-2 font-mono text-xs text-fd-muted-foreground">
              dump.sql
            </figcaption>
            <SqlDumpSample />
            <p className="border-t px-4 py-2 text-xs text-fd-muted-foreground">
              A dump from {namesInSentence(sqlImportDatabases)}, pasted, dropped or fetched from a
              public GitHub repository.
            </p>
          </figure>
        </div>
      </div>
    </section>
  );
}
