// The plural of a word as Rails makes it (IM-10.4), for the table a `foreign_key: true` means. The
// rules are the ones of `activesupport/lib/active_support/inflections.rb` (8.1), in the order Rails
// tries them (the last defined first), so they give what Rails gives, `human` to `humen` included.
// The Rust core's `rails_plurals.rs` has the same list.

/** One rule: a word with this ending keeps the first `kept` letters of it and gets `added`. */
export type EndingRule = {
  ending: string;
  kept: number;
  added: string;
  /** The ending must be the whole word. */
  isWholeWord?: true;
  /** A letter must stand before the ending, and none of these. */
  notAfter?: string;
};

export const rule = (ending: string, kept: number, added: string): EndingRule => ({
  ending,
  kept,
  added,
});
export const wholeWord = (ending: string, kept: number, added: string): EndingRule => ({
  ...rule(ending, kept, added),
  isWholeWord: true,
});

const pluralRules: readonly EndingRule[] = [
  // The irregular words, each with its plural, which stays as it is.
  rule("zombies", 1, "ombies"),
  rule("zombie", 1, "ombies"),
  rule("moves", 1, "oves"),
  rule("move", 1, "oves"),
  rule("sexes", 1, "exes"),
  rule("sex", 1, "exes"),
  rule("children", 1, "hildren"),
  rule("child", 1, "hildren"),
  rule("men", 1, "en"),
  rule("man", 1, "en"),
  rule("people", 1, "eople"),
  rule("person", 1, "eople"),
  // The regular ones.
  rule("quiz", 4, "zes"),
  wholeWord("oxen", 4, ""),
  wholeWord("ox", 2, "en"),
  wholeWord("mice", 1, "ice"),
  wholeWord("lice", 1, "ice"),
  wholeWord("mouse", 1, "ice"),
  wholeWord("louse", 1, "ice"),
  rule("matrix", 4, "ices"),
  rule("matrex", 4, "ices"),
  rule("vertix", 4, "ices"),
  rule("vertex", 4, "ices"),
  rule("indix", 3, "ices"),
  rule("index", 3, "ices"),
  rule("x", 1, "es"),
  rule("ch", 2, "es"),
  rule("ss", 2, "es"),
  rule("sh", 2, "es"),
  { ...rule("y", 0, "ies"), notAfter: "aeiouy" },
  rule("quy", 2, "ies"),
  rule("hive", 4, "s"),
  { ...rule("fe", 0, "ves"), notAfter: "f" },
  rule("lf", 1, "ves"),
  rule("rf", 1, "ves"),
  rule("sis", 0, "ses"),
  rule("ta", 1, "a"),
  rule("ia", 1, "a"),
  rule("tum", 1, "a"),
  rule("ium", 1, "a"),
  rule("buffalo", 6, "oes"),
  rule("tomato", 5, "oes"),
  rule("bus", 2, "ses"),
  rule("alias", 5, "es"),
  rule("status", 6, "es"),
  rule("octopi", 5, "i"),
  rule("viri", 3, "i"),
  rule("octopus", 5, "i"),
  rule("virus", 3, "i"),
  wholeWord("axis", 2, "es"),
  wholeWord("testis", 4, "es"),
  rule("s", 0, "s"),
  rule("", 0, "s"),
];

/** Words that are their own plural and singular, alone or after something that is no letter, digit or `_`. */
const uncountableWords = [
  "equipment",
  "information",
  "rice",
  "money",
  "species",
  "series",
  "fish",
  "sheep",
  "jeans",
  "police",
];

function isUncountable(word: string): boolean {
  const lowerCased = word.toLowerCase();
  return uncountableWords.some(
    (uncountable) =>
      lowerCased.endsWith(uncountable) &&
      !/[\p{L}\p{N}_]$/u.test(word.slice(0, word.length - uncountable.length)),
  );
}

function takesRule(word: string, { ending, isWholeWord, notAfter }: EndingRule): boolean {
  const before = word.slice(0, Math.max(0, word.length - ending.length));
  if (word.slice(before.length).toLowerCase() !== ending) {
    return false;
  }
  if (isWholeWord) {
    return before === "";
  }
  return (
    notAfter === undefined || (before !== "" && !notAfter.includes(before.at(-1)!.toLowerCase()))
  );
}

/** The word with the first rule its ending takes; the word itself when none does. */
export function inflect(word: string, rules: readonly EndingRule[]): string {
  const found = isUncountable(word)
    ? undefined
    : rules.find((candidate) => takesRule(word, candidate));
  return found ? word.slice(0, word.length - found.ending.length + found.kept) + found.added : word;
}

/** The word as Rails makes it plural: `category` is `categories`, `person` is `people`. */
export const pluralOf = (word: string): string => (word === "" ? "" : inflect(word, pluralRules));
