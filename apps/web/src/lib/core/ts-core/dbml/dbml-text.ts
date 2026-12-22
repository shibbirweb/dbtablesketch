// Names, strings and expressions as DBML writes them, so that the Rust core's reader
// (crates/dbtablesketch-core/src/dbml/literals.rs) gives back the same text.

const plainName = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** The control characters with an escape of their own; any other is written as `\u001f`. */
const controlCharacterEscapes: Record<string, string> = {
  "\0": "\\0",
  "\b": "\\b",
  "\v": "\\v",
  "\f": "\\f",
  "\r": "\\r",
};

/** Whether DBML reads the name without quotes. */
export function isPlainName(name: string): boolean {
  return plainName.test(name);
}

/** The text with backslashes and control characters escaped, all but tabs and line ends. */
function escapedText(text: string): string {
  return text
    .replaceAll("\\", "\\\\")
    .replace(/\p{Cc}/gu, (character) =>
      character === "\t" || character === "\n"
        ? character
        : (controlCharacterEscapes[character] ??
          `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`),
    );
}

/** The text in double quotes, on one line. */
export function inDoubleQuotes(text: string): string {
  return `"${escapedText(text).replaceAll('"', '\\"').replaceAll("\n", "\\n")}"`;
}

/** A name, bare when it is plain. */
export function dbmlName(name: string): string {
  return isPlainName(name) ? name : inDoubleQuotes(name);
}

function isBlank(line: string): boolean {
  return /^[ \t]*$/.test(line);
}

/**
 * The inside of a `'''` string with what its reader would take off written as escapes: a blank
 * first and last line, and the indentation that all lines with text share.
 */
function withKeptIndentation(text: string): string {
  const lines = text.split("\n");
  if (lines.length > 1 && isBlank(lines[0]!)) {
    lines.splice(0, 2, `${lines[0]}\\n${lines[1]}`);
  }
  if (lines.length > 1 && isBlank(lines.at(-1)!)) {
    lines.splice(-2, 2, `${lines.at(-2)}\\n${lines.at(-1)}`);
  }
  const firstPlace = lines.findIndex((line) => !isBlank(line));
  const firstLine = lines[firstPlace];
  const indentation = firstLine?.[0];
  if (
    firstLine !== undefined &&
    (indentation === " " || indentation === "\t") &&
    lines.every((line) => isBlank(line) || line.startsWith(indentation))
  ) {
    // A line that begins with an escape shares no indentation with the others.
    lines[firstPlace] = `${indentation === " " ? "\\u0020" : "\\t"}${firstLine.slice(1)}`;
  }
  return lines.join("\n");
}

/** A string: in `'''` when it has a line end, otherwise in `'`. */
export function dbmlString(text: string): string {
  if (text.includes("\n")) {
    // A quote before another one or at the end could close the string too early.
    const escaped = escapedText(text).replace(/'(?='|$)/g, "\\'");
    return `'''${withKeptIndentation(escaped)}'''`;
  }
  return `'${escapedText(text).replaceAll("'", "\\'")}'`;
}

/**
 * SQL in backticks. Only an escaped backtick is an escape there, so an odd number of backslashes
 * before a backtick or at the end gets a space, or the last one would escape what follows.
 */
export function dbmlExpression(expression: string): string {
  const escaped = expression
    .replace(/\\+(?=`|$)/g, (backslashes) =>
      backslashes.length % 2 === 1 ? `${backslashes} ` : backslashes,
    )
    .replaceAll("`", "\\`");
  return `\`${escaped}\``;
}
