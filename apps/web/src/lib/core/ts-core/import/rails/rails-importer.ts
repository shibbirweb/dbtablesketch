// The importer of a Rails `db/schema.rb` (IM-10), found by its first words, before SQL, since a
// view in it holds SQL.
import type { Importer } from "../importer";
import { railsDialectOf } from "./rails-dialect";
import { RailsSchemaReading, readSchemaCalls } from "./rails-tables";

/** Whether the first thing after comments and blank lines is `ActiveRecord::Schema`. */
export function looksLikeRailsSchema(text: string): boolean {
  let rest = text.trimStart();
  while (rest.startsWith("#") || rest.startsWith("=begin")) {
    const end = rest.startsWith("#") ? "\n" : "\n=end";
    const endsAt = rest.indexOf(end);
    if (endsAt === -1) {
      return false;
    }
    rest = rest.slice(endsAt + end.length).trimStart();
  }
  return /^ActiveRecord::Schema\b/.test(rest);
}

export const railsImporter: Importer = {
  format: "rails",
  detects: looksLikeRailsSchema,
  async parse({ text, dialect, diagramDialect }, job) {
    const calls = readSchemaCalls(text);
    const reading = new RailsSchemaReading(railsDialectOf(calls, dialect, diagramDialect));
    for (const [index, call] of calls.entries()) {
      await job.reportWhenDue(index, calls.length);
      reading.read(call);
    }
    return reading.finish();
  },
};
