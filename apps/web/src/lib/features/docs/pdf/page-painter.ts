// Draws on the pages of the PDF, from the top down, and starts a new page where one is full. It knows
// texts, lines of tables and links, and nothing of what a diagram is.
import { shareWidth } from "./column-widths.ts";
import type { TextStyle } from "./font-sources.ts";
import { pdfNumber } from "./pdf-file.ts";
import type { PdfFonts } from "./pdf-fonts.ts";
import { tidyText } from "./text-characters.ts";
import { wrapText } from "./wrap-text.ts";

/** A4, in points. */
export const pageSize = { width: 595.28, height: 841.89 };
export const pageMargin = 42;
const contentWidth = pageSize.width - pageMargin * 2;
const contentBottom = pageSize.height - pageMargin - 18;

/** Red, green and blue, from 0 to 1. */
const colors = {
  text: "0.1 0.12 0.16",
  muted: "0.36 0.4 0.46",
  link: "0.11 0.31 0.75",
  key: "0.55 0.33 0",
  line: "0.82 0.84 0.87",
  headerFill: "0.95 0.96 0.97",
};

export type TextColor = "text" | "muted" | "link" | "key";

/** `target` is the key of the table a click leads to. */
export type TextPart = { text: string; color?: TextColor; target?: string };

export type Paragraph = {
  parts: readonly TextPart[];
  style: TextStyle;
  /** In points; 8.5 when left out. */
  size?: number;
};

/** A cell's paragraphs, one below the other. */
export type Cell = readonly Paragraph[];

export type LinkArea = { x: number; y: number; width: number; height: number; target: string };

export type PaintedPage = { content: string; links: LinkArea[] };

type LinePart = TextPart & { width: number };
type PaintedLine = { parts: LinePart[]; style: TextStyle; size: number };

const defaultSize = 8.5;
const cellPadding = 5;
const lineHeightOf = (size: number) => size * 1.42;

export const paragraph = (
  text: string,
  style: TextStyle = "regular",
  color: TextColor = "text",
  size?: number,
): Paragraph => ({ parts: [{ text, color }], style, ...(size === undefined ? {} : { size }) });

export class PagePainter {
  #pages: PaintedPage[] = [];
  #fonts: PdfFonts;
  /** From the top of the page. */
  #y = 0;
  /** What the foot of every page says, and the number of the first; null for none. */
  #footer: { text: string; firstPageNumber: number } | null;

  constructor(fonts: PdfFonts, footerText?: string, firstPageNumber = 1) {
    this.#fonts = fonts;
    this.#footer = footerText === undefined ? null : { text: footerText, firstPageNumber };
    this.startPage();
  }

  get #page(): PaintedPage {
    return this.#pages.at(-1)!;
  }

  startPage(): void {
    this.#endPage();
    this.#pages.push({ content: "", links: [] });
    this.#y = pageMargin;
  }

  /** The painted pages; nothing is painted after it. */
  finish(): readonly PaintedPage[] {
    this.#endPage();
    return this.#pages;
  }

  /** The foot is painted last, so a page is read aloud and copied from its top down. */
  #endPage(): void {
    if (this.#footer !== null && this.#pages.length > 0) {
      const { text, firstPageNumber } = this.#footer;
      this.#paintFooter(text, String(firstPageNumber + this.#pages.length - 1));
    }
  }

  space(height: number): void {
    this.#y += height;
  }

  /** Starts a new page unless this much is free on this one. */
  #keepTogether(height: number): void {
    if (this.#y + height > contentBottom && this.#y > pageMargin) {
      this.startPage();
    }
  }

  #paintText(text: string, style: TextStyle, size: number, color: TextColor, x: number): void {
    // The letters stand on a line about a third of the size above the line's lower edge.
    const baseline = pageSize.height - this.#y - lineHeightOf(size) + size * 0.4;
    let runX = x;
    for (const { resourceName, codes, width } of this.#fonts.runsOf(style, size, text)) {
      this.#page.content +=
        `BT /${resourceName} ${pdfNumber(size)} Tf ${colors[color]} rg ` +
        `${pdfNumber(runX)} ${pdfNumber(baseline)} Td <${codes}> Tj ET\n`;
      runX += width;
    }
  }

  #paintLine({ parts, style, size }: PaintedLine, x: number): void {
    let partX = x;
    for (const { text, color = "text", target, width } of parts) {
      this.#paintText(text, style, size, color, partX);
      if (target !== undefined) {
        this.#page.links.push({ x: partX, y: this.#y, width, height: lineHeightOf(size), target });
      }
      partX += width;
    }
    this.#y += lineHeightOf(size);
  }

  #fill(x: number, y: number, width: number, height: number, color: "line" | "headerFill"): void {
    const lowerEdge = pageSize.height - y - height;
    this.#page.content += `${colors[color]} rg ${[x, lowerEdge, width, height].map(pdfNumber).join(" ")} re f\n`;
  }

  #linesOf({ parts, style, size = defaultSize }: Paragraph, width: number): PaintedLine[] {
    // Only a text of one part has spaces at its ends to lose; between parts they are ours.
    const tidyParts =
      parts.length === 1 ? [{ ...parts[0]!, text: tidyText(parts[0]!.text) }] : parts;
    const text = tidyParts.map((part) => part.text).join("");
    const measured = (character: string) => this.#fonts.characterWidth(style, size, character);
    return wrapText(text, width, measured).map(({ start, end }) => {
      const lineParts: LinePart[] = [];
      let partStart = 0;
      for (const part of tidyParts) {
        const partText = text.slice(
          Math.max(start, partStart),
          Math.min(end, partStart + part.text.length),
        );
        if (Math.max(start, partStart) < Math.min(end, partStart + part.text.length)) {
          const partWidth = this.#fonts.textWidth(style, size, partText);
          lineParts.push({ ...part, text: partText, width: partWidth });
        }
        partStart += part.text.length;
      }
      return { parts: lineParts, style, size };
    });
  }

  /** A text over the page's width, onto the next pages when it is long. */
  paragraph(text: Paragraph): void {
    for (const line of this.#linesOf(text, contentWidth)) {
      this.#keepTogether(lineHeightOf(line.size));
      this.#paintLine(line, pageMargin);
    }
  }

  /** A heading, kept on one page with the first lines of what it is over. */
  heading(text: string): void {
    this.space(16);
    this.#keepTogether(70);
    this.paragraph(paragraph(text, "semibold", "text", 11));
    this.space(5);
  }

  /** A smaller heading inside the contents. */
  subheading(text: string): void {
    this.#keepTogether(40);
    this.paragraph(paragraph(text, "semibold", "muted", 9.5));
    this.space(2);
  }

  /** A line with a text on the left and a short one on the right, both linked. */
  entry(text: string, endText: string, target: string): void {
    const size = 9.5;
    const endWidth = this.#fonts.textWidth("regular", size, endText);
    const lines = this.#linesOf(
      { parts: [{ text, color: "link", target }], style: "mono", size },
      contentWidth - 48,
    );
    this.#keepTogether(lines.length * lineHeightOf(size) + 5);
    for (const [position, line] of lines.entries()) {
      const top = this.#y;
      this.#paintLine(line, pageMargin);
      if (position === 0) {
        const bottom = this.#y;
        this.#y = top;
        const endX = pageMargin + contentWidth - endWidth;
        this.#paintText(endText, "regular", size, "text", endX);
        this.#page.links.push({
          x: endX,
          y: top,
          width: endWidth,
          height: lineHeightOf(size),
          target,
        });
        this.#y = bottom;
      }
    }
    this.space(2);
    this.#fill(pageMargin, this.#y, contentWidth, 0.5, "line");
    this.space(3);
  }

  /**
   * A table. Its header row is repeated on every page it runs onto, and a row stays on one page
   * unless it is higher than a page.
   */
  table(headers: readonly string[], rows: readonly (readonly Cell[])[]): void {
    const headerCells = headers.map((header): Cell => [paragraph(header, "semibold", "muted")]);
    const widths = shareWidth(
      headers.map((_, column) =>
        [headerCells, ...rows].reduce(
          (widest, cells) => Math.max(widest, this.#wantedWidth(cells[column]!)),
          0,
        ),
      ),
      contentWidth,
    );
    const linesOfRow = (cells: readonly Cell[]) =>
      cells.map((cell, column) =>
        cell.flatMap((text) => this.#linesOf(text, widths[column]! - cellPadding * 2)),
      );
    const headerLines = linesOfRow(headerCells);
    const headerHeight = heightOfRow(headerLines);

    const paintHeader = () => {
      this.#fill(pageMargin, this.#y, contentWidth, headerHeight, "headerFill");
      this.#paintRow(headerLines, widths);
    };
    const startNextPage = () => {
      this.startPage();
      paintHeader();
    };
    const pageHeight = contentBottom - pageMargin - headerHeight;

    this.#keepTogether(headerHeight + 30);
    paintHeader();
    for (const row of rows) {
      let lines = linesOfRow(row);
      if (this.#y + heightOfRow(lines) > contentBottom && heightOfRow(lines) <= pageHeight) {
        startNextPage();
      }
      while (this.#y + heightOfRow(lines) > contentBottom) {
        const freeHeight = contentBottom - this.#y;
        const fitting = lines.map((cellLines) => linesThatFit(cellLines, freeHeight));
        if (fitting.some((count) => count > 0)) {
          this.#paintRow(
            lines.map((cellLines, column) => cellLines.slice(0, fitting[column])),
            widths,
          );
          lines = lines.map((cellLines, column) => cellLines.slice(fitting[column]));
        }
        startNextPage();
      }
      this.#paintRow(lines, widths);
    }
  }

  #wantedWidth(cell: Cell): number {
    let widest = 0;
    for (const { parts, style, size = defaultSize } of cell) {
      const text = parts.map((part) => part.text).join("");
      for (const line of tidyText(text).split("\n")) {
        widest = Math.max(widest, this.#fonts.textWidth(style, size, line));
      }
    }
    // A little more than measured, so that sums of rounded numbers never break a line.
    return widest + cellPadding * 2 + 0.1;
  }

  #paintRow(lines: readonly PaintedLine[][], widths: readonly number[]): void {
    const top = this.#y;
    let x = pageMargin;
    for (const [column, cellLines] of lines.entries()) {
      this.#y = top + cellPadding / 2 + 1;
      for (const line of cellLines) {
        this.#paintLine(line, x + cellPadding);
      }
      x += widths[column]!;
    }
    this.#y = top + heightOfRow(lines);
    this.#fill(pageMargin, this.#y - 0.5, contentWidth, 0.5, "line");
  }

  #paintFooter(text: string, endText: string): void {
    const size = 7.5;
    this.#y = pageSize.height - pageMargin - lineHeightOf(size);
    const [line] = this.#linesOf(paragraph(text, "regular", "muted", size), contentWidth - 60);
    if (line !== undefined) {
      this.#paintLine(line, pageMargin);
      this.#y -= lineHeightOf(size);
    }
    const endX = pageMargin + contentWidth - this.#fonts.textWidth("regular", size, endText);
    this.#paintText(endText, "regular", size, "muted", endX);
  }
}

function heightOfRow(lines: readonly PaintedLine[][]): number {
  const heights = lines.map((cellLines) =>
    cellLines.reduce((height, { size }) => height + lineHeightOf(size), 0),
  );
  return Math.max(...heights, lineHeightOf(defaultSize)) + cellPadding + 2;
}

function linesThatFit(lines: readonly PaintedLine[], height: number): number {
  let used = cellPadding + 2;
  let count = 0;
  for (const { size } of lines) {
    used += lineHeightOf(size);
    if (used > height) {
      break;
    }
    count += 1;
  }
  return count;
}
