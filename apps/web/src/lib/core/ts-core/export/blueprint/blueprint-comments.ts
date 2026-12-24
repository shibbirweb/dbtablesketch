// The comments at the top of a Laravel Blueprint draft (EX-04.4): what the file is, and a line for
// everything the draft leaves out or says otherwise than the diagram.
import type { Diagram, Table } from "@dbtablesketch/core-protocol";

import { dialectDisplayNames } from "../dialect-display-names";
import type { LaravelDialect } from "../laravel/laravel-column-types";
import { shown } from "./blueprint-columns";

/** Something of the diagram that the draft says otherwise than the diagram, or not at all. */
export type DraftOmission = {
  /** The name of its table, or of the schema or enum type it is. */
  subject: string;
  what: string;
};

/** The schema every database has, which needs no name. */
export const defaultSchemaName = ({ dialect }: LaravelDialect): string =>
  dialect === "sqlserver" ? "dbo" : "public";

/** The schemas and enum types, which a draft makes none of. */
export function namespaceOmissions({ schema }: Diagram, laravel: LaravelDialect): DraftOmission[] {
  const { sql } = laravel;
  return [
    ...(sql.hasSchemas ? schema.schemas : [])
      .filter(({ name }) => name !== defaultSchemaName(laravel))
      .map(({ name }) => ({
        subject: name,
        what: "The schema has to be there before the migrations run, since a draft makes none",
      })),
    ...(sql.hasEnumTypes ? schema.enums : []).map(({ name }) => ({
      subject: name,
      what: "The enum type is left out, since a draft makes none",
    })),
  ];
}

/** The checks of a table and its columns, which a draft has none of. */
export function checkOmissions(table: Table): string[] {
  return [...table.columns.flatMap(({ checks }) => checks), ...table.checks].map(
    ({ name, expression }) =>
      shown(
        `The check ${name ? `${name} ` : ""}(${expression}) is left out, since a draft has no checks`,
      ),
  );
}

/** The comments with a line break after each, every text on the one line of its `#`. */
export function draftComments(
  { name, dialect }: Diagram,
  omissions: readonly DraftOmission[],
): string {
  const lines = [
    name,
    `Laravel Blueprint draft for ${dialectDisplayNames[dialect]}, exported from DBTableSketch`,
    ...(omissions.length > 0
      ? ["", "What the draft leaves out or says otherwise than the diagram:"]
      : []),
    ...omissions.map(({ subject, what }) => `${subject}: ${what}`),
  ];
  return lines.map((line) => `${`# ${shown(line)}`.trimEnd()}\n`).join("");
}
