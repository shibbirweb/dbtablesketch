// Reads a PDF back for the tests, with a reader that is not ours.
import { getDocument, type PDFDocumentProxy } from "pdfjs-dist/legacy/build/pdf.mjs";

export type ReadLink = { area: number[]; pageNumber: number };

export type ReadPage = {
  /** The texts as they are drawn, in order, with one space between them. */
  text: string;
  links: ReadLink[];
  /** The fonts its texts use. */
  fonts: { name: string; isEmbedded: boolean }[];
};

export type ReadPdf = { title: string; pages: ReadPage[]; size: { width: number; height: number } };

async function readPage(document: PDFDocumentProxy, pageNumber: number): Promise<ReadPage> {
  const page = await document.getPage(pageNumber);
  const { items } = await page.getTextContent({ disableNormalization: true });
  const links: ReadLink[] = [];
  for (const { subtype, dest, rect } of await page.getAnnotations()) {
    if (subtype === "Link") {
      links.push({ area: rect, pageNumber: (await document.getPageIndex(dest[0])) + 1 });
    }
  }
  const { fnArray: operators, argsArray: operands } = await page.getOperatorList();
  const fontIds = new Set(
    operators.flatMap((_, position) => {
      const [first] = (operands[position] ?? []) as unknown[];
      return typeof first === "string" && /_f\d+$/.test(first) ? [first] : [];
    }),
  );
  return {
    text: items
      .flatMap((item) => ("str" in item && item.str.trim() !== "" ? [item.str.trim()] : []))
      .join(" "),
    links,
    fonts: [...fontIds].map((fontId) => {
      const font = page.commonObjs.get(fontId) as { name: string; missingFile?: boolean };
      return { name: font.name, isEmbedded: font.missingFile !== true };
    }),
  };
}

export async function readPdf(file: Blob): Promise<ReadPdf> {
  const task = getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    // For the fonts' names.
    fontExtraProperties: true,
    verbosity: 0,
  });
  const document = await task.promise;
  try {
    const { info } = await document.getMetadata();
    const { width, height } = (await document.getPage(1)).getViewport({ scale: 1 });
    const pages: ReadPage[] = [];
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      pages.push(await readPage(document, pageNumber));
    }
    return { title: (info as { Title?: string }).Title ?? "", pages, size: { width, height } };
  } finally {
    await task.destroy();
  }
}
