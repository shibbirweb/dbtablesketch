// The YAML of a `draft.yaml` (EX-04): keys and texts of one line, quoted whenever YAML could read
// them as something else, by the rules of `symfony/yaml`, which Blueprint reads its draft with.

/** Words YAML reads as a value and not as a text, in one of its versions. */
const valueWords = ["null", "true", "false", "yes", "no", "on", "off", "y", "n"];

/** A key that needs no quotes. */
const plainName = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** A text that begins as a name does; its other characters mean something only in some places. */
const plainText = /^[A-Za-z_][\x20-\x7e]*$/;

function isPlain(text: string): boolean {
  return (
    !valueWords.includes(text.toLowerCase()) && plainText.test(text) && !/: | #|[: ]$/.test(text)
  );
}

const quoted = (text: string): string => `'${text.replaceAll("'", "''")}'`;

/** A text without line breaks as YAML: plain, or in single quotes, where only `'` is doubled. */
export function yamlText(text: string): string {
  return isPlain(text) ? text : quoted(text);
}

/** `key: value` this many levels deep; without a value the key of what stands below it. */
export function yamlLine(level: number, key: string, value: string | false | null): string {
  const writtenKey = plainName.test(key) ? yamlText(key) : quoted(key);
  const writtenValue = value === null ? "" : ` ${value === false ? "false" : yamlText(value)}`;
  return `${"  ".repeat(level)}${writtenKey}:${writtenValue}`;
}
