// PHP literals and line comments for the Laravel migrations (EX-03).

/** A single-quoted PHP string: only `\` and `'` mean something in it, line breaks stay as they are. */
export function phpText(text: string): string {
  return `'${text.replaceAll("\\", "\\\\").replaceAll("'", "\\'")}'`;
}

/** A PHP value: a text, a number as JavaScript writes it, `true`, `false`, `null` or a list of texts. */
export function phpValue(value: string | number | boolean | null | readonly string[]): string {
  if (typeof value === "string") {
    return phpText(value);
  }
  if (typeof value === "object" && value !== null) {
    return `[${value.map(phpText).join(", ")}]`;
  }
  return String(value);
}

/** A text as `//` lines, one per line of it. A closing tag is split, since it ends PHP even there. */
export function phpCommentLines(text: string): string[] {
  return text
    .replaceAll("?>", "? >")
    .split(/\r\n|\r|\n/)
    .map((line) => (line === "" ? "//" : `// ${line}`));
}
