// The data dictionary as a PDF (DC-05): a cover, the contents with page numbers, and every table from
// a page of its own with what its docs page shows. It runs in a worker (data-dictionary-worker.ts).
// The same diagram on the same day gives the same bytes.
import { dataDictionaryMessages } from "#lib/i18n/data-dictionary-messages.ts";
import { docsMessages } from "#lib/i18n/docs-messages.ts";

import {
  shownDocsName,
  type DocsColumn,
  type DocsRelationship,
  type DocsTable,
  type DocsTableName,
} from "../docs-description.ts";
import type { DataDictionaryContent, DataDictionaryWords } from "./data-dictionary-content.ts";
import {
  PagePainter,
  pageSize,
  paragraph,
  type Cell,
  type PaintedPage,
  type TextPart,
} from "./page-painter.ts";
import { PdfFile, pdfNumber, pdfText } from "./pdf-file.ts";
import { PdfFonts, type LoadFont } from "./pdf-fonts.ts";

export type WrittenDataDictionary = {
  file: Blob;
  /** Characters the fonts lack: drawn as a box, and named on the cover. */
  missingCharacters: readonly string[];
};

export type DataDictionaryProgress = { writtenTables: number; tableCount: number };

const words = dataDictionaryMessages;
/** How many missing characters the cover names. */
const namedCharacterCount = 24;

/** What a link to a table leads by; of two tables of one name the first is taken, as in the docs. */
const targetOf = ({ schemaName, name }: DocsTableName) => JSON.stringify([schemaName, name]);

function shownDay(exportDay: string): string {
  return new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" }).format(
    new Date(`${exportDay}T00:00:00Z`),
  );
}

function paintCover(
  painter: PagePainter,
  content: DataDictionaryContent,
  missingCharacters: readonly string[],
): void {
  painter.space(150);
  painter.paragraph(paragraph(words.title, "semibold", "muted", 13));
  painter.space(4);
  painter.paragraph(paragraph(content.name, "semibold", "text", 30));
  if (content.description !== "") {
    painter.space(12);
    painter.paragraph(paragraph(content.description, "regular", "text", 11));
  }
  painter.space(28);
  const { counts } = content;
  const facts = [
    [words.database, content.dialectName],
    [words.exported, shownDay(content.exportDay)],
    [words.counts.tables, counts.tables.toLocaleString("en")],
    [words.counts.columns, counts.columns.toLocaleString("en")],
    [words.counts.relationships, counts.relationships.toLocaleString("en")],
  ] as const;
  for (const [label, text] of facts) {
    painter.paragraph({
      parts: [{ text: `${label}: `, color: "muted" }, { text }],
      style: "regular",
      size: 11,
    });
    painter.space(3);
  }
  if (missingCharacters.length > 0) {
    painter.space(20);
    const codes = missingCharacters
      .slice(0, namedCharacterCount)
      .map(
        (character) => `U+${character.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`,
      );
    painter.paragraph(
      paragraph(words.missingCharacters(missingCharacters.length, codes), "regular", "muted", 9),
    );
  }
}

function paintContents(
  painter: PagePainter,
  { sections, tables }: DataDictionaryContent,
  pageNumbers: ReadonlyMap<string, number>,
): void {
  painter.paragraph(paragraph(words.contents, "semibold", "text", 20));
  painter.space(10);
  if (tables.length === 0) {
    painter.paragraph(paragraph(docsMessages.noTables, "regular", "muted", 10));
  }
  let position = 0;
  for (const { schemaName, groups } of sections) {
    if (schemaName !== null) {
      painter.heading(schemaName);
    }
    for (const { name, tableCount } of groups) {
      // As on the overview: tables without a group need a heading only beside a group's.
      if (name !== null || groups.length > 1) {
        painter.space(8);
        painter.subheading(name ?? docsMessages.noGroup);
      }
      for (const table of tables.slice(position, position + tableCount)) {
        const target = targetOf(table);
        painter.entry(shownDocsName(table), String(pageNumbers.get(target) ?? ""), target);
      }
      position += tableCount;
    }
  }
}

function keyCell({ isPrimaryKey, isUnique, references }: DocsColumn): Cell {
  const { keys } = docsMessages;
  const parts: TextPart[] = [
    ...(isPrimaryKey ? [{ text: keys.primary, color: "key" } as const] : []),
    ...(isUnique ? [{ text: keys.unique }] : []),
    ...references.map(
      ({ table }) => ({ text: keys.foreign, color: "link", target: targetOf(table) }) as const,
    ),
  ];
  return [
    {
      parts: parts.flatMap((part, index) => (index === 0 ? [part] : [{ text: " " }, part])),
      style: "mono",
    },
  ];
}

function typeCell({ typeText, enumValues }: DocsColumn): Cell {
  const type = paragraph(typeText, "mono");
  if (enumValues === null) {
    return [type];
  }
  const values =
    enumValues.length === 0 ? docsMessages.noValues : `${words.values}: ${enumValues.join(", ")}`;
  return [type, paragraph(values, "regular", "muted", 7.5)];
}

function relationshipRow(
  { kind, name, columnNames, otherTable, otherColumnNames, onDelete, onUpdate }: DocsRelationship,
  isReferencedBy: boolean,
  { relationshipKinds, referentialActions, referentialDefault }: DataDictionaryWords,
): Cell[] {
  const tableName = shownDocsName(otherTable);
  const otherNames =
    otherColumnNames.length === 0
      ? tableName
      : otherColumnNames.map((columnName) => `${tableName}.${columnName}`).join(", ");
  const own: Cell = [paragraph(columnNames.join(", "), "mono")];
  const other: Cell = [
    { parts: [{ text: otherNames, color: "link", target: targetOf(otherTable) }], style: "mono" },
  ];
  const actionText = (action: typeof onDelete) =>
    action === null ? referentialDefault : referentialActions[action];
  return [
    ...(isReferencedBy ? [other, own] : [own, other]),
    [paragraph(relationshipKinds[kind])],
    [paragraph(name ?? "", "mono")],
    [paragraph(actionText(onDelete))],
    [paragraph(actionText(onUpdate))],
  ];
}

function paintTable(painter: PagePainter, table: DocsTable, appWords: DataDictionaryWords): void {
  const nameCell = (name: string | null, comment = ""): Cell => [
    name ? paragraph(name, "mono") : paragraph(appWords.generatedName, "regular", "muted"),
    ...(comment === "" ? [] : [paragraph(comment, "regular", "muted")]),
  ];

  painter.paragraph(paragraph(shownDocsName(table), "semibold", "text", 20));
  const facts = [
    ...(table.schemaName === null ? [] : [`${docsMessages.schema}: ${table.schemaName}`]),
    ...(table.groupName === null ? [] : [`${docsMessages.group}: ${table.groupName}`]),
  ];
  if (facts.length > 0) {
    painter.paragraph(paragraph(facts.join(" · "), "regular", "muted", 9));
  }
  if (table.comment !== "") {
    painter.space(6);
    painter.paragraph(paragraph(table.comment, "regular", "text", 9.5));
  }

  painter.heading(docsMessages.columns);
  if (table.columns.length === 0) {
    painter.paragraph(paragraph(docsMessages.noColumns, "regular", "muted"));
  } else {
    const { columnFields } = docsMessages;
    painter.table(
      [
        columnFields.name,
        columnFields.type,
        columnFields.nullable,
        columnFields.default,
        columnFields.key,
        columnFields.attributes,
        columnFields.comment,
      ],
      table.columns.map((column) => [
        [paragraph(column.name, "mono")],
        typeCell(column),
        [paragraph(column.isNullable ? docsMessages.yes : docsMessages.no)],
        [paragraph(column.defaultText ?? "", "mono")],
        keyCell(column),
        [paragraph(column.attributes.join(", "))],
        [paragraph(column.comment)],
      ]),
    );
  }

  if (table.indexes.length > 0) {
    const { indexFields } = docsMessages;
    painter.heading(docsMessages.indexes);
    painter.table(
      [indexFields.name, indexFields.columns, indexFields.kind, indexFields.method],
      table.indexes.map(({ name, comment, parts, kind, method }) => [
        nameCell(name, comment),
        [paragraph(parts.join(", "), "mono")],
        [paragraph(appWords.indexKinds[kind])],
        [paragraph(method ?? "", "mono")],
      ]),
    );
  }

  if (table.checks.length > 0) {
    const { checkFields } = docsMessages;
    painter.heading(docsMessages.checks);
    painter.table(
      [checkFields.name, checkFields.column, checkFields.expression],
      table.checks.map(({ name, columnName, expression }) => [
        nameCell(name),
        [paragraph(columnName ?? "", "mono")],
        [paragraph(expression, "mono")],
      ]),
    );
  }

  const fields = words.relationshipFields;
  const detailFields = [fields.kind, fields.name, fields.onDelete, fields.onUpdate];
  if (table.references.length > 0) {
    painter.heading(docsMessages.references);
    painter.table(
      [fields.columns, fields.references, ...detailFields],
      table.references.map((relationship) => relationshipRow(relationship, false, appWords)),
    );
  }
  if (table.referencedBy.length > 0) {
    painter.heading(docsMessages.referencedBy);
    painter.table(
      [fields.referencedBy, fields.columns, ...detailFields],
      table.referencedBy.map((relationship) => relationshipRow(relationship, true, appWords)),
    );
  }
}

export async function writeDataDictionary(
  content: DataDictionaryContent,
  loadFont: LoadFont,
  onProgress: (progress: DataDictionaryProgress) => void = () => {},
): Promise<WrittenDataDictionary> {
  const { tables } = content;
  const footerText = `${content.name} · ${words.title}`;
  const fonts = await PdfFonts.load([content, footerText, words, docsMessages], loadFont);
  const { missingCharacters } = fonts;

  const cover = new PagePainter(fonts);
  paintCover(cover, content, missingCharacters);
  const coverPages = cover.finish();
  // Painted once only to count its pages, on which every page number depends.
  const uncountedContents = new PagePainter(fonts);
  paintContents(uncountedContents, content, new Map());
  const contentsPageCount = uncountedContents.finish().length;

  const file = new PdfFile();
  const catalog = file.reserve();
  const pageTree = file.reserve();
  const information = file.reserve();
  const fontResources = file.reserve();

  type WrittenPage = { objectNumber: number; content: number; links: PaintedPage["links"] };
  async function writePage({ content: drawing, links }: PaintedPage): Promise<WrittenPage> {
    const page = { objectNumber: file.reserve(), content: file.reserve(), links };
    await file.writeStream(page.content, drawing);
    return page;
  }

  const pageNumbers = new Map<string, number>();
  const tablePages: WrittenPage[] = [];
  const firstTablePage = coverPages.length + contentsPageCount + 1;
  for (const [position, table] of tables.entries()) {
    const painter = new PagePainter(fonts, footerText, firstTablePage + tablePages.length);
    if (!pageNumbers.has(targetOf(table))) {
      pageNumbers.set(targetOf(table), firstTablePage + tablePages.length);
    }
    paintTable(painter, table, content.words);
    for (const page of painter.finish()) {
      tablePages.push(await writePage(page));
    }
    onProgress({ writtenTables: position + 1, tableCount: tables.length });
  }

  const contents = new PagePainter(fonts, footerText, coverPages.length + 1);
  paintContents(contents, content, pageNumbers);
  const pages: WrittenPage[] = [];
  for (const page of [...coverPages, ...contents.finish()]) {
    pages.push(await writePage(page));
  }
  pages.push(...tablePages);

  for (const page of pages) {
    const annotations = page.links.flatMap(({ x, y, width, height, target }) => {
      const targetPage = pages[(pageNumbers.get(target) ?? 0) - 1];
      if (targetPage === undefined) {
        return [];
      }
      const annotation = file.reserve();
      const upperEdge = pageSize.height - y;
      const area = [x, upperEdge - height, x + width, upperEdge].map(pdfNumber).join(" ");
      file.write(
        annotation,
        `<< /Type /Annot /Subtype /Link /Rect [${area}] /Border [0 0 0] ` +
          `/Dest [${targetPage.objectNumber} 0 R /XYZ null ${pdfNumber(pageSize.height)} null] >>`,
      );
      return [`${annotation} 0 R`];
    });
    file.write(
      page.objectNumber,
      `<< /Type /Page /Parent ${pageTree} 0 R /Contents ${page.content} 0 R` +
        `${annotations.length === 0 ? "" : ` /Annots [${annotations.join(" ")}]`} >>`,
    );
  }

  file.write(fontResources, await fonts.write(file));
  file.write(
    pageTree,
    `<< /Type /Pages /Count ${pages.length} /MediaBox [0 0 ${pageSize.width} ${pageSize.height}] ` +
      `/Resources << /Font ${fontResources} 0 R >> ` +
      `/Kids [${pages.map(({ objectNumber }) => `${objectNumber} 0 R`).join(" ")}] >>`,
  );
  file.write(
    catalog,
    `<< /Type /Catalog /Pages ${pageTree} 0 R /ViewerPreferences << /DisplayDocTitle true >> >>`,
  );
  file.write(
    information,
    `<< /Title ${pdfText(footerText)} /Producer (DBTableSketch) ` +
      `/CreationDate (D:${content.exportDay.replaceAll("-", "")}) >>`,
  );
  return { file: file.finish(catalog, information), missingCharacters };
}
