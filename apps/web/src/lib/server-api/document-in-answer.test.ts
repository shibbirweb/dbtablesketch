import { readFileSync } from "node:fs";

import { expect, test } from "vitest";

import { cutDocumentOut } from "./document-in-answer.ts";

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

test("DC-01.4 the document comes out byte for byte as the server stored it", () => {
  const documentText = `{\n  "format": "dbtablesketch",\n  "format_version": 7,\n  "id": "shop",\n  "name": "দোকান } {",\n  "schema": { "tables": [] }\n}`;
  const answer = `{"revision":3,"updated_at":"2026-12-25T00:00:00Z","visibility":"private","share_id":null,"document":${documentText}}`;
  const cutDocument = cutDocumentOut(bytesOf(answer));
  expect(cutDocument?.diagramId).toBe("shop");
  expect(new TextDecoder().decode(cutDocument?.bytes)).toBe(documentText);
});

test("DC-01.4 a document longer than the start that is searched comes out whole", () => {
  const documentText = JSON.stringify({ id: 'a"b', name: "é".repeat(5000) });
  const cutDocument = cutDocumentOut(bytesOf(`{"revision":1,"document":${documentText}}\n`));
  expect(cutDocument?.diagramId).toBe('a"b');
  expect(new TextDecoder().decode(cutDocument?.bytes)).toBe(documentText);
});

test("DC-01.4 a file as the app writes it is cut out, not read whole", () => {
  const documentText = readFileSync(
    new URL("../../../tests/design-parity/fixtures/online-shop.dbts.json", import.meta.url),
    "utf8",
  ).trimEnd();
  const cutDocument = cutDocumentOut(bytesOf(`{"revision":2,"document":${documentText}}`));
  expect(cutDocument?.diagramId).toBe("design-parity-online-shop");
  expect(new TextDecoder().decode(cutDocument?.bytes)).toBe(documentText);
});

test.each([
  ["no document", '{"revision":1}'],
  ["null", "null"],
  ["nothing", ""],
  ["a document that is not an object", '{"document":"shop"}'],
  ["a document whose id comes after an object", '{"document":{"schema":{},"id":"shop"}}'],
  ["an id that is not plain letters", '{"document":{"id":"দোকান"}}'],
  ["a field after the document", '{"document":{"id":"shop"},"revision":1}'],
  ["an answer cut short", '{"document":{"id":"shop"'],
  ["a document in another object", '{"other":{"document":{"id":"shop"}}}'],
])("DC-01.4 %s is left to be read whole", (_name, answer) => {
  expect(cutDocumentOut(bytesOf(answer))).toBeNull();
});
