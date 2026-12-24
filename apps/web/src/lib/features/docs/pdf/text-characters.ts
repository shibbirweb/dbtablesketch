// Texts of the diagram as the PDF writes them.

/** Spaces in a row count as one and every line break is `\n`, as the docs' pages show a text. */
export function tidyText(text: string): string {
  return text
    .replaceAll(/\r\n?|[\u2028\u2029]/g, "\n")
    .replaceAll(/[^\S\n]*\n[^\S\n]*/g, "\n")
    .replaceAll(/(?:(?![\n\u00a0])[\s\p{Cc}])+/gu, " ")
    .trim();
}

/** Each character with the marks that belong to it. */
export function charactersOf(text: string): string[] {
  return text.match(/\P{M}\p{M}*|\p{M}+/gu) ?? [];
}
