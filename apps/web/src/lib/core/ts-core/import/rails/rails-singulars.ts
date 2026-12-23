// The singular of a word as Rails makes it (IM-10.5), for the column a foreign key without a
// `column:` means. The rules are the ones of `activesupport/lib/active_support/inflections.rb`
// (8.1), in the order Rails tries them (the last defined first), so they give what Rails gives,
// `caves` to `cafe` included. The Rust core's `rails_singulars.rs` has the same list.
import { inflect, rule, wholeWord, type EndingRule } from "./rails-plurals";

const singularRules: readonly EndingRule[] = [
  // The irregular words, each with its singular, which stays as it is.
  rule("zombies", 1, "ombie"),
  rule("zombie", 1, "ombie"),
  rule("moves", 1, "ove"),
  rule("move", 1, "ove"),
  rule("sexes", 1, "ex"),
  rule("sex", 1, "ex"),
  rule("children", 1, "hild"),
  rule("child", 1, "hild"),
  rule("men", 1, "an"),
  rule("man", 1, "an"),
  rule("people", 1, "erson"),
  rule("person", 1, "erson"),
  // The regular ones.
  rule("databases", 8, ""),
  rule("quizzes", 4, ""),
  rule("matrices", 4, "ix"),
  rule("vertices", 4, "ex"),
  rule("indices", 3, "ex"),
  wholeWord("oxen", 2, ""),
  rule("aliases", 5, ""),
  rule("alias", 5, ""),
  rule("statuses", 6, ""),
  rule("status", 6, ""),
  rule("octopus", 5, "us"),
  rule("octopi", 5, "us"),
  rule("virus", 3, "us"),
  rule("viri", 3, "us"),
  wholeWord("axis", 1, "xis"),
  wholeWord("axes", 1, "xis"),
  rule("crisis", 4, "is"),
  rule("crises", 4, "is"),
  rule("testis", 4, "is"),
  rule("testes", 4, "is"),
  rule("shoes", 4, ""),
  rule("oes", 1, ""),
  rule("buses", 3, ""),
  rule("bus", 3, ""),
  wholeWord("mice", 1, "ouse"),
  wholeWord("lice", 1, "ouse"),
  rule("xes", 1, ""),
  rule("ches", 2, ""),
  rule("sses", 2, ""),
  rule("shes", 2, ""),
  rule("movies", 1, "ovie"),
  rule("series", 1, "eries"),
  { ...rule("ies", 0, "y"), notAfter: "aeiouy" },
  rule("quies", 2, "y"),
  rule("lves", 1, "f"),
  rule("rves", 1, "f"),
  rule("tives", 4, ""),
  rule("hives", 4, ""),
  { ...rule("ves", 0, "fe"), notAfter: "f" },
  // `analysis`, `basis`, `diagnosis`, `prognosis`, `synopsis`, `thesis` and `parenthesis`.
  ...["analy", "ba", "diagno", "progno", "synop", "the"].flatMap((start) => [
    rule(`${start}sis`, start.length, "sis"),
    rule(`${start}ses`, start.length, "sis"),
  ]),
  rule("ta", 1, "um"),
  rule("ia", 1, "um"),
  rule("news", 1, "ews"),
  rule("ss", 2, ""),
  rule("s", 0, ""),
];

/** The word as Rails makes it singular: `categories` is `category`, `people` is `person`. */
export const singularOf = (word: string): string => inflect(word, singularRules);
