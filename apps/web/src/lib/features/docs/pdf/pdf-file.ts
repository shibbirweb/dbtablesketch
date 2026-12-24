// The parts of a PDF file that know nothing of what it says: numbered objects, compressed streams,
// and the table at the end that says where each object is (ISO 32000-1, 7.5).
import { deflate } from "./deflate.ts";

type Bytes = Uint8Array<ArrayBuffer>;

const asBytes = (text: string) => new TextEncoder().encode(text);

/** A number as PDF writes it: never with an exponent, and short. */
export function pdfNumber(value: number): string {
  return String(Math.round(value * 100) / 100);
}

export function hexOf(value: number): string {
  return value.toString(16).padStart(4, "0");
}

/** UTF-16, big end first, in hexadecimal. */
export function utf16Hex(text: string): string {
  let hex = "";
  for (let position = 0; position < text.length; position += 1) {
    hex += hexOf(text.charCodeAt(position));
  }
  return hex;
}

/** A text of the file's own, such as its title. */
export function pdfText(text: string): string {
  return `<feff${utf16Hex(text)}>`;
}

export class PdfFile {
  #parts: Bytes[] = [];
  #length = 0;
  /** Where each object starts, by its number less one. */
  #starts: number[] = [];

  constructor() {
    // The second line's bytes tell programs that move files that this one is not text.
    this.#append(asBytes("%PDF-1.7\n%"));
    this.#append(new Uint8Array([0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  }

  #append(bytes: Bytes): void {
    this.#parts.push(bytes);
    this.#length += bytes.length;
  }

  /** The number of an object that is written later, so others can name it before. */
  reserve(): number {
    this.#starts.push(0);
    return this.#starts.length;
  }

  write(objectNumber: number, body: string): void {
    this.#starts[objectNumber - 1] = this.#length;
    this.#append(asBytes(`${objectNumber} 0 obj\n${body}\nendobj\n`));
  }

  async writeStream(objectNumber: number, content: Bytes | string, entries = ""): Promise<void> {
    const bytes = await deflate(typeof content === "string" ? asBytes(content) : content);
    this.#starts[objectNumber - 1] = this.#length;
    this.#append(
      asBytes(
        `${objectNumber} 0 obj\n<< /Length ${bytes.length} /Filter /FlateDecode ${entries}>>\nstream\n`,
      ),
    );
    this.#append(bytes);
    this.#append(asBytes("\nendstream\nendobj\n"));
  }

  /** Ends the file; `catalog` and `information` are the numbers of those two objects. */
  finish(catalog: number, information: number): Blob {
    const tableStart = this.#length;
    const size = this.#starts.length + 1;
    const rows = this.#starts.map((start) => `${String(start).padStart(10, "0")} 00000 n \n`);
    this.#append(
      asBytes(
        `xref\n0 ${size}\n0000000000 65535 f \n${rows.join("")}trailer\n` +
          `<< /Size ${size} /Root ${catalog} 0 R /Info ${information} 0 R >>\n` +
          `startxref\n${tableStart}\n%%EOF\n`,
      ),
    );
    return new Blob(this.#parts, { type: "application/pdf" });
  }
}
