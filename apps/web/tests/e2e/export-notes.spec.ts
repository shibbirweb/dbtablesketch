// Notes in exports (SN-05.1): a note is drawn in an SVG and in an image, and an SQL export leaves
// it out. Image export is on the real editor alone (the design preview writes only JSON).
import { expect, test, type Page } from "@playwright/test";

import { openSample } from "./canvas-behavior-pages";
import { generateDiagram } from "./canvas-diagrams";
import { readFixture } from "./design-parity-pages";
import {
  downloadBytes,
  openExportWithFormat,
  openWideDiagram,
  pixelSizeOf,
  readSvg,
} from "./export-images-pages";

/** The online shop's notes as written in its fixture: id and full text. */
function onlineShopNotes(): { id: string; content: string }[] {
  const document = JSON.parse(readFixture("online-shop").text) as {
    schema: { notes: { id: string; content: string }[] };
  };
  return document.schema.notes;
}

/** The first words of a note, which the drawing may wrap or cut after. */
function firstWordsOf(content: string): string {
  return content.split(" ").slice(0, 2).join(" ");
}

/** The red, green, blue and alpha of one pixel of an image file. */
async function pixelAt(
  page: Page,
  bytes: Buffer,
  position: { x: number; y: number },
): Promise<number[]> {
  return page.evaluate(
    async ({ base64, point }) => {
      const binary = atob(base64);
      const imageBytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([imageBytes], { type: "image/png" }));
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext("2d")!;
      context.drawImage(bitmap, 0, 0);
      return [...context.getImageData(point.x, point.y, 1, 1).data];
    },
    { base64: bytes.toString("base64"), point: position },
  );
}

test.describe("notes in exports", () => {
  test("SN-05.1 an SVG export holds every note with its text", async ({ page }) => {
    await openSample(page, "real");
    const dialog = await openExportWithFormat(page, "SVG");

    const svgText = (await downloadBytes(page, dialog)).toString("utf8");
    const noteIds = await page.evaluate(
      (text) =>
        [
          ...new DOMParser().parseFromString(text, "image/svg+xml").querySelectorAll("[data-note]"),
        ].map((note) => note.getAttribute("data-note") ?? ""),
      svgText,
    );
    const noteTexts = await page.evaluate(
      (text) =>
        [
          ...new DOMParser()
            .parseFromString(text, "image/svg+xml")
            .querySelectorAll("[data-note] text"),
        ].map((textElement) => textElement.textContent ?? ""),
      svgText,
    );

    const notes = onlineShopNotes();
    expect(notes).toHaveLength(3);
    expect(noteIds.sort()).toEqual(notes.map((note) => note.id).sort());
    const drawnText = noteTexts.join(" ");
    for (const note of notes) {
      expect(drawnText, note.id).toContain(firstWordsOf(note.content));
    }
    expect((await readSvg(page, svgText)).isXml).toBe(true);
  });

  test("SN-05.1 a PNG export is drawn with the notes", async ({ page }) => {
    // One table at the left and one note 3,000 units to its right, 100 by 72.
    const generated = generateDiagram(1, { name: "Note far right", noteEvery: 1 });
    const diagram = JSON.parse(generated.text) as {
      schema: { notes: { id: string }[] };
      layout: { notes: Record<string, { x: number; y: number; width: number; height: number }> };
    };
    const noteId = diagram.schema.notes[0]!.id;
    const noteBox = diagram.layout.notes[noteId]!;
    noteBox.x = 3000;
    await openWideDiagram(page, { id: generated.id, text: JSON.stringify(diagram) }, 1);

    const dialog = await openExportWithFormat(page, "PNG");
    await dialog.getByText("Standard (1.25x)", { exact: true }).click();
    const bytes = await downloadBytes(page, dialog);
    const size = await pixelSizeOf(page, bytes, "image/png");

    // The image reaches the note's right edge plus the 40 unit margin, at 1.25x.
    const margin = 40;
    expect(size.width).toBeGreaterThanOrEqual(Math.floor((3000 + noteBox.width + margin) * 1.25));
    // A point inside the note, near its bottom right corner and away from its text, is not
    // the image's background.
    const insideNote = {
      x: Math.round(size.width - (margin + 16) * 1.25),
      y: Math.round((margin + noteBox.y + noteBox.height - 16) * 1.25),
    };
    const background = await pixelAt(page, bytes, { x: size.width - 1, y: size.height - 1 });
    const noteBody = await pixelAt(page, bytes, insideNote);
    expect(noteBody).not.toEqual(background);
    expect(noteBody[3]).toBe(255);
  });

  test("SN-05.1 an SQL export of a diagram with notes leaves them out", async ({ page }) => {
    await openSample(page, "real");
    const dialog = await openExportWithFormat(page, "PostgreSQL");

    const sql = (await downloadBytes(page, dialog)).toString("utf8");

    expect(sql).toContain("CREATE TABLE");
    for (const note of onlineShopNotes()) {
      expect(sql, note.id).not.toContain(firstWordsOf(note.content));
      expect(sql, note.id).not.toContain(note.content);
    }
  });
});
