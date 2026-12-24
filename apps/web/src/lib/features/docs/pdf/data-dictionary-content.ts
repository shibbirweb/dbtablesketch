// What a data dictionary is written from: plain data that the page gives its worker (DC-05), made
// from the docs' description, so the PDF says what the docs' pages say.
import type { ReferentialAction, RelationshipKind } from "@dbtablesketch/core-protocol";

import { kindLabel } from "#lib/features/canvas-ui/line-label.ts";
import { messages } from "#lib/i18n/en.ts";

import type { DocsDescription, DocsIndex, DocsTable } from "../docs-description.ts";

/** The app's words for values of the diagram. The worker is given them, since en.ts is large. */
export type DataDictionaryWords = {
  indexKinds: Record<DocsIndex["kind"], string>;
  relationshipKinds: Record<RelationshipKind, string>;
  referentialActions: Record<ReferentialAction, string>;
  referentialDefault: string;
  generatedName: string;
};

export type DataDictionaryContent = {
  name: string;
  description: string;
  dialectName: string;
  /** The day of the export, `2026-12-25`. */
  exportDay: string;
  counts: DocsDescription["counts"];
  /** The headings of the contents, each with how many of the tables come below it. */
  sections: { schemaName: string | null; groups: { name: string | null; tableCount: number }[] }[];
  tables: readonly DocsTable[];
  words: DataDictionaryWords;
};

const twoDigits = (value: number) => String(value).padStart(2, "0");

/** `exportedAt` counts as the day it is where the person is. */
export function dataDictionaryContent(
  description: DocsDescription,
  exportedAt: Date,
): DataDictionaryContent {
  const { name, dialect, counts, sections, tables } = description;
  return {
    name,
    description: description.description,
    dialectName: messages.dialectNames[dialect],
    exportDay: [
      exportedAt.getFullYear(),
      twoDigits(exportedAt.getMonth() + 1),
      twoDigits(exportedAt.getDate()),
    ].join("-"),
    counts,
    sections: sections.map(({ schemaName, groups }) => ({
      schemaName,
      groups: groups.map((group) => ({ name: group.name, tableCount: group.tables.length })),
    })),
    tables,
    words: {
      indexKinds: messages.indexEditing.kinds,
      relationshipKinds: {
        one_to_one: kindLabel("one_to_one"),
        many_to_one: kindLabel("many_to_one"),
        many_to_many: kindLabel("many_to_many"),
      },
      referentialActions: messages.referentialActions,
      referentialDefault: messages.referentialDefault,
      generatedName: messages.indexEditing.generatedName,
    },
  };
}
