// The Markdown that shows a public diagram in a README or a pull request (SH-04.1).

/** The name as a link's text: on one line, with the characters that would end it escaped. */
function escapeLinkText(text: string): string {
  return text
    .replaceAll(/\s*[\r\n]+\s*/g, " ")
    .replaceAll(/[[\]\\]/g, (character) => `\\${character}`);
}

export function markdownLink(diagramName: string, shareLink: string): string {
  return `[${escapeLinkText(diagramName)}](${shareLink})`;
}

export function markdownImageWithLink(
  diagramName: string,
  imageAddress: string,
  shareLink: string,
): string {
  return `[![${escapeLinkText(diagramName)}](${imageAddress})](${shareLink})`;
}
