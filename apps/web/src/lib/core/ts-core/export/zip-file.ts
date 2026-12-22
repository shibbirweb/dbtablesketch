// The zip of an export with several files (EX-03.1): local headers with their files, the central
// directory and the end record of the zip format (APPNOTE.TXT 4.3), and nothing else. Files are
// stored without compression, so the bytes are the same on every platform and in both cores (the
// Rust core's `zip_file.rs` writes the same ones).
import { CoreFailure } from "../core-failure";
import type { ExportedFile } from "./exporter";

export const zipMimeType = "application/zip";

const localHeaderSignature = 0x04034b50;
const centralHeaderSignature = 0x02014b50;
const endRecordSignature = 0x06054b50;
const localHeaderLength = 30;
const centralHeaderLength = 46;
const endRecordLength = 22;

/** Version 2.0 of the format, which every program that reads zips knows. */
const formatVersion = 20;
/** Unix (3) in the high byte, so that programs read the names and the file mode as they are. */
const versionMadeBy = (3 << 8) | formatVersion;
/** Bit 11: names are UTF-8. */
const utf8NameFlag = 0x0800;
/** A regular file that its owner may write and everyone may read (0644), in the high 16 bits. */
const externalAttributes = 0o100644 * 0x10000;
/** The largest number the format's 16-bit fields hold. */
const largestShortNumber = 0xffff;

const earliestTime = Date.UTC(1980, 0, 1);
const latestTime = Date.UTC(2107, 11, 31, 23, 59, 58);

let checksumTable: Uint32Array | null = null;

/** The 256 steps of CRC-32 (polynomial 0xEDB88320), built the first time a zip needs them. */
function checksumSteps(): Uint32Array {
  if (checksumTable === null) {
    checksumTable = Uint32Array.from({ length: 256 }, (_, byte) => {
      let step = byte;
      for (let bit = 0; bit < 8; bit += 1) {
        step = step & 1 ? (step >>> 1) ^ 0xedb88320 : step >>> 1;
      }
      return step;
    });
  }
  return checksumTable;
}

/** The CRC-32 of the bytes, as zips and PNGs use it. */
export function crc32(bytes: Uint8Array): number {
  const steps = checksumSteps();
  let checksum = 0xffffffff;
  for (const byte of bytes) {
    checksum = steps[(checksum ^ byte) & 0xff]! ^ (checksum >>> 8);
  }
  return (checksum ^ 0xffffffff) >>> 0;
}

/** A time as the format's date and time (two-second steps, UTC), held between 1980 and 2107. */
function dosDateAndTime(milliseconds: number): { date: number; time: number } {
  const moment = new Date(Math.min(Math.max(milliseconds, earliestTime), latestTime));
  return {
    date:
      ((moment.getUTCFullYear() - 1980) << 9) |
      ((moment.getUTCMonth() + 1) << 5) |
      moment.getUTCDate(),
    time:
      (moment.getUTCHours() << 11) |
      (moment.getUTCMinutes() << 5) |
      Math.floor(moment.getUTCSeconds() / 2),
  };
}

/** Writes little-endian numbers and bytes one after the other into a buffer of a known length. */
class ZipWriter {
  readonly bytes: Uint8Array<ArrayBuffer>;
  private readonly view: DataView;
  offset = 0;

  constructor(length: number) {
    this.bytes = new Uint8Array(length);
    this.view = new DataView(this.bytes.buffer);
  }

  writeShorts(...numbers: number[]): void {
    for (const number of numbers) {
      this.view.setUint16(this.offset, number, true);
      this.offset += 2;
    }
  }

  writeLongs(...numbers: number[]): void {
    for (const number of numbers) {
      this.view.setUint32(this.offset, number, true);
      this.offset += 4;
    }
  }

  writeBytes(bytes: Uint8Array): void {
    this.bytes.set(bytes, this.offset);
    this.offset += bytes.length;
  }
}

/**
 * The bytes of a zip with the files in the order given, each dated `time` (milliseconds since
 * 1970). No files give an empty zip. More files, or a longer path, than the format can count fail
 * with `too_large`.
 */
export function zipOf(files: readonly ExportedFile[], time: number): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const entries = files.map((file) => {
    const content = encoder.encode(file.text);
    return { path: encoder.encode(file.path), content, checksum: crc32(content), offset: 0 };
  });
  if (
    entries.length > largestShortNumber ||
    entries.some((entry) => entry.path.length > largestShortNumber)
  ) {
    throw new CoreFailure(
      "too_large",
      "This export has too many files or too long a name for a zip",
    );
  }
  let centralDirectoryLength = 0;
  let filesLength = 0;
  for (const { path, content } of entries) {
    filesLength += localHeaderLength + path.length + content.length;
    centralDirectoryLength += centralHeaderLength + path.length;
  }
  const writer = new ZipWriter(filesLength + centralDirectoryLength + endRecordLength);
  const modified = dosDateAndTime(time);

  /** The fields both headers of a file share, from the version needed to the extra length (0). */
  const writeSharedFields = (entry: (typeof entries)[number]): void => {
    writer.writeShorts(formatVersion, utf8NameFlag, 0, modified.time, modified.date);
    writer.writeLongs(entry.checksum, entry.content.length, entry.content.length);
    writer.writeShorts(entry.path.length, 0);
  };

  for (const entry of entries) {
    entry.offset = writer.offset;
    writer.writeLongs(localHeaderSignature);
    writeSharedFields(entry);
    writer.writeBytes(entry.path);
    writer.writeBytes(entry.content);
  }
  for (const entry of entries) {
    writer.writeLongs(centralHeaderSignature);
    writer.writeShorts(versionMadeBy);
    writeSharedFields(entry);
    // No comment, the first disk, no internal attributes.
    writer.writeShorts(0, 0, 0);
    writer.writeLongs(externalAttributes, entry.offset);
    writer.writeBytes(entry.path);
  }
  writer.writeLongs(endRecordSignature);
  writer.writeShorts(0, 0, entries.length, entries.length);
  writer.writeLongs(centralDirectoryLength, filesLength);
  writer.writeShorts(0);
  return writer.bytes;
}
