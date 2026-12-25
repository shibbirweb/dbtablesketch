// What the static mode editor does today, as the landing page shows it (WS-02, the first beta in
// docs/plans/07-site.md). Every section reads its names, lists and counts from here, and
// product-facts.test.ts checks them against the app's own registries, so the page cannot say
// more than the app does.

/** A database, with the id the core uses for it as a diagram dialect. */
export type ProductDatabase = { id: string; name: string };

/** One file format, counted once whatever its dialects; `detail` is one short line about it. */
export type ProductFormat = { id: string; name: string; detail: string };

const mysql: ProductDatabase = { id: "mysql", name: "MySQL" };
const mariadb: ProductDatabase = { id: "mariadb", name: "MariaDB" };
const postgresql: ProductDatabase = { id: "postgresql", name: "PostgreSQL" };
const sqlite: ProductDatabase = { id: "sqlite", name: "SQLite" };
const sqlserver: ProductDatabase = { id: "sqlserver", name: "SQL Server" };

/** The databases a new diagram is drawn for, and the status bar switches a diagram between. */
export const designDatabases: readonly ProductDatabase[] = [
  mysql,
  mariadb,
  postgresql,
  sqlite,
  sqlserver,
];

/** The databases whose SQL dumps the importer reads. */
export const sqlImportDatabases: readonly ProductDatabase[] = [
  mysql,
  mariadb,
  postgresql,
  sqlite,
  sqlserver,
];

/** The databases SQL export writes. */
export const sqlExportDatabases: readonly ProductDatabase[] = [
  mysql,
  mariadb,
  postgresql,
  sqlite,
  sqlserver,
];

/** Every database the editor works with today: drawn for, imported or exported. */
export const supportedDatabases: readonly ProductDatabase[] = [
  mysql,
  mariadb,
  postgresql,
  sqlite,
  sqlserver,
];

/** Hosted databases whose schema dumps import with their dialect (DB-03). */
export const hostedDatabases: readonly string[] = [
  "Supabase",
  "Neon",
  "Amazon RDS for PostgreSQL",
  "PlanetScale",
  "Amazon RDS for MySQL",
];

/** `MySQL, MariaDB or PostgreSQL`: the names of databases or formats joined for a sentence. */
export function namesInSentence(entries: readonly { name: string }[], lastJoiner = "or"): string {
  const names = entries.map((entry) => entry.name);
  if (names.length < 2) {
    return names.join("");
  }
  return `${names.slice(0, -1).join(", ")} ${lastJoiner} ${names.at(-1)}`;
}

/** What import reads; the ids are the importer registry's formats. */
export const importFormats: readonly ProductFormat[] = [
  {
    id: "sql",
    name: "SQL",
    detail: `Paste or drop a dump from ${namesInSentence(sqlImportDatabases)}.`,
  },
  { id: "dbml", name: "DBML", detail: "A .dbml file, with its groups, notes and records." },
  {
    id: "rails",
    name: "Rails schema.rb",
    detail: "The db/schema.rb of a Rails app, with its keys, indexes and enums.",
  },
  {
    id: "dbtablesketch",
    name: "JSON",
    detail: "A diagram file saved by DBTableSketch.",
  },
];

/** Where import takes a schema from; the ids are the import dialog's sources. */
export const importSources: readonly { id: string; name: string }[] = [
  { id: "paste", name: "pasted" },
  { id: "upload", name: "uploaded" },
  { id: "github", name: "fetched from a public GitHub repository" },
];

/** What the editor writes; the ids are the export registry's, with SQL counted once. */
export const exportFormats: readonly ProductFormat[] = [
  {
    id: "sql",
    name: "SQL",
    detail: `CREATE TABLE statements for ${namesInSentence(sqlExportDatabases)}.`,
  },
  { id: "json", name: "JSON", detail: "Everything in the diagram, to open again later." },
  { id: "dbml", name: "DBML", detail: "The schema as DBML text." },
  {
    id: "markdownForAi",
    name: "Markdown for AI",
    detail: "The schema as Markdown, to paste into an AI assistant.",
  },
  {
    id: "dataDictionaryPdf",
    name: "Data dictionary (PDF)",
    detail: "Every table and column with its type and comment, as a PDF.",
  },
  {
    id: "laravelMigrations",
    name: "Laravel migrations",
    detail: "A zip with one migration per table, for Laravel 13.",
  },
  {
    id: "laravelBlueprint",
    name: "Laravel Blueprint",
    detail: "A draft.yaml with one model per table, for Laravel Blueprint.",
  },
  {
    id: "adonisMigrations",
    name: "AdonisJS migrations",
    detail: "A zip with one Lucid migration per table, for AdonisJS 7 or 6.",
  },
  { id: "webp", name: "WebP", detail: "A small, sharp image for docs and chats." },
  {
    id: "png",
    name: "PNG",
    detail: "A lossless image, with a transparent background if you like.",
  },
  { id: "jpg", name: "JPG", detail: "An image that opens anywhere." },
  { id: "svg", name: "SVG", detail: "A vector image that stays sharp at any size." },
];

/** The numbers the landing page shows, each the length of the list it links to. */
export const productCounts = {
  databases: supportedDatabases.length,
  importFormats: importFormats.length,
  exportFormats: exportFormats.length,
};
