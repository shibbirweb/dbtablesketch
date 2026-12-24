import { readdirSync, readFileSync } from "node:fs";

import { describe, expect, test } from "vitest";

import { readDiagramLink } from "./diagram-link.ts";
import { longestLinkLength } from "./longest-link.ts";
import { readSnapshotData, snapshotLinkOf } from "./snapshot-link.ts";

const packagesFolder = new URL("../../../../../../packages/", import.meta.url);
const appAddress = "https://example.test/app/";

function fixturePaths(folder: string): string[] {
  return readdirSync(new URL(folder, packagesFolder))
    .filter((fileName) => fileName.endsWith(".dbts.json"))
    .map((fileName) => `${folder}${fileName}`);
}

const readFixture = (path: string): ArrayBuffer =>
  new Uint8Array(readFileSync(new URL(path, packagesFolder))).buffer;

const bytesOf = (text: string) => new TextEncoder().encode(text).buffer as ArrayBuffer;

/** Text that hardly compresses, the same in every run. */
function noise(length: number): string {
  let state = 1;
  return Array.from({ length }, () => {
    state = (state * 48_271) % 2_147_483_647;
    return String.fromCharCode(33 + (state % 90));
  }).join("");
}

function dataOf(link: string): string {
  const read = readDiagramLink(new URL(link));
  if (read === null || read === "wrong_link" || read.kind !== "snapshot") {
    throw new Error("The link is not a snapshot link");
  }
  return read.text;
}

async function linkOf(document: ArrayBuffer): Promise<string> {
  const link = await snapshotLinkOf(document, appAddress);
  if (link === null) {
    throw new Error("The link is too long");
  }
  return link;
}

describe("the link that holds a diagram", () => {
  test.each([
    ...fixturePaths("file-format/fixtures/valid/"),
    ...fixturePaths("file-format/fixtures/newer/"),
    ...fixturePaths("core-protocol/fixtures/document-diff/"),
  ])("PG-07.1 %s comes back byte for byte", async (path) => {
    const document = readFixture(path);
    const link = await linkOf(document);
    expect(link).toMatch(/^https:\/\/example\.test\/app\/#snapshot=[\w-]+$/);
    const read = await readSnapshotData(dataOf(link));
    expect(read !== null && Buffer.from(read).equals(Buffer.from(document))).toBe(true);
  });

  test("PG-07.1 the link is the app's address without its search and hash", async () => {
    const link = await snapshotLinkOf(bytesOf("{}"), `${appAddress}?driver=pgsql#ddl=x`);
    expect(link).toMatch(/^https:\/\/example\.test\/app\/#snapshot=/);
  });

  test("PG-07.1 a link cut anywhere is not read", async () => {
    const data = dataOf(await linkOf(readFixture("file-format/fixtures/valid/blog.dbts.json")));
    for (const length of [1, 10, Math.floor(data.length / 2), data.length - 8]) {
      expect(await readSnapshotData(data.slice(0, length)), `${length} characters`).toBeNull();
    }
  });

  test("PG-07.1 text that is not base64url or not compressed is not read", async () => {
    for (const data of ["", "a b", "ab+/", "ab==", "____________"]) {
      expect(await readSnapshotData(data), data).toBeNull();
    }
  });

  test("PG-07.1 a short link that unpacks to more than the limit is not read", async () => {
    const link = await linkOf(bytesOf("a".repeat(11 * 1024 * 1024)));
    expect(link.length).toBeLessThan(20_000);
    expect(await readSnapshotData(dataOf(link))).toBeNull();
  });

  test("PG-07.1 a document as large as the limit is read", async () => {
    const data = dataOf(await linkOf(bytesOf("a".repeat(1000))));
    expect((await readSnapshotData(data, 1000))?.byteLength).toBe(1000);
    expect(await readSnapshotData(data, 999)).toBeNull();
  });

  test("PG-07.2 no link is longer than 64000 characters", async () => {
    let fittingLength = 0;
    let tooLongLength = 100_000;
    while (tooLongLength - fittingLength > 1) {
      const middle = Math.floor((fittingLength + tooLongLength) / 2);
      if ((await snapshotLinkOf(bytesOf(noise(middle)), appAddress)) === null) {
        tooLongLength = middle;
      } else {
        fittingLength = middle;
      }
    }
    const longest = await linkOf(bytesOf(noise(fittingLength)));
    expect(longest.length).toBeLessThanOrEqual(longestLinkLength);
    expect(longest.length).toBeGreaterThan(longestLinkLength - 20);
  });
});
