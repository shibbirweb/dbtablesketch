// Cuts the document out of the server's answer as the bytes it was stored as. Reading 2,000 tables
// and writing them out again holds an open page up for longer than a task may take (DC-01.4), and
// whoever takes the bytes reads them in the core's worker anyway.

/** More than the fields before the document and the document's first ones ever take. */
const longestStart = 2048;

/** The fields before the document have no objects, and in a text the quotes would be escaped. */
const documentField = /^\s*\{[^{}]*?"document"\s*:\s*(?=\{)/;

/** The file format writes only texts and numbers before `id` (06-data-model.md, File format). */
const firstFields =
  /^\{\s*(?:"[^"\\]*"\s*:\s*(?:"(?:[^"\\]|\\.)*"|\d+)\s*,\s*)*?"id"\s*:\s*("(?:[^"\\]|\\.)*")/;

const closingBrace = "}".charCodeAt(0);

/**
 * The document of an answer that ends with it, and the document's id. Null when the answer does not
 * look like that, which says nothing about whether it is right: then it has to be read whole.
 */
export function cutDocumentOut(
  answer: ArrayBuffer,
): { diagramId: string; bytes: ArrayBuffer } | null {
  const answerBytes = new Uint8Array(answer);
  // A letter for each byte, so a place in the text is the same place in the bytes.
  const start = String.fromCharCode(...answerBytes.subarray(0, longestStart));
  const documentStart = documentField.exec(start)?.[0].length;
  if (documentStart === undefined) {
    return null;
  }
  const writtenId = firstFields.exec(start.slice(documentStart))?.[1];
  const answerEnd = answerBytes.lastIndexOf(closingBrace);
  const documentEnd = answerBytes.lastIndexOf(closingBrace, answerEnd - 1) + 1;
  const isLastField = isBlank(answerBytes.subarray(documentEnd, answerEnd));
  if (writtenId === undefined || documentEnd <= documentStart || !isLastField) {
    return null;
  }
  const diagramId = readId(writtenId);
  return diagramId === null ? null : { diagramId, bytes: answer.slice(documentStart, documentEnd) };
}

function isBlank(bytes: Uint8Array): boolean {
  return bytes.every((byte) => byte === 0x20 || byte === 0x0a || byte === 0x0d || byte === 0x09);
}

/** The id as JSON writes it; null for one that is not plain ASCII, whose letters are not bytes. */
function readId(writtenId: string): string | null {
  if (/[^\x20-\x7e]/.test(writtenId)) {
    return null;
  }
  try {
    return JSON.parse(writtenId) as string;
  } catch {
    return null;
  }
}
