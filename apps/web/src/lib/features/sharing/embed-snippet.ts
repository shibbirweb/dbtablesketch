// The HTML that puts a public diagram into another page (SH-03.1).

/** Safe between double quotes in HTML. */
function escapeAttribute(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export function embedSnippet(embedAddress: string, diagramName: string): string {
  return `<iframe src="${escapeAttribute(embedAddress)}" title="${escapeAttribute(diagramName)}" width="100%" height="600" style="border: 0" allow="fullscreen" allowfullscreen></iframe>`;
}
