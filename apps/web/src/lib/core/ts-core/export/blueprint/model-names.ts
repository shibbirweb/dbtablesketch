// The models of a Laravel Blueprint draft (EX-04.1): the name of each table's model, and whether
// Laravel finds the table by it. Laravel makes the table's name of the model's with the plural of
// Doctrine's inflector; the few rules here give the same or say that they do not know, and then the
// draft names the table. The Rust core's `model_names.rs` has the same lists.
import type { Table } from "@dbtablesketch/core-protocol";

/** The model of a table in a draft. */
export type DraftModel = {
  /** The model's name, which no other model of the draft has in any letter case. */
  name: string;
  /** The table as the draft writes it, with its schema. */
  tableName: string;
  /** Laravel may take the model's table to be another, so the draft names it (`meta: table:`). */
  namesTable: boolean;
  /** The table's own name, when Laravel or PHP cannot take it as it is. */
  refusedName: string | null;
};

/** The singular of the words with these endings, the first that fits; any other loses its `s`. */
const singularEndings: readonly (readonly [ending: string, singular: string])[] = [
  ["people", "person"],
  ["children", "child"],
  ["men", "man"],
  ["feet", "foot"],
  ["teeth", "tooth"],
  ["geese", "goose"],
  ["mice", "mouse"],
  ["criteria", "criterion"],
  ["media", "medium"],
  ["series", "series"],
  ["species", "species"],
  ["news", "news"],
  ["isms", "ism"],
  ["asms", "asm"],
  ["sms", "sms"],
  ["alias", "alias"],
  ["atlas", "atlas"],
  ["bias", "bias"],
  ["canvas", "canvas"],
  ["lens", "lens"],
  ["menus", "menu"],
  ["cpus", "cpu"],
  ["gpus", "gpu"],
  ["skus", "sku"],
  ["apis", "api"],
  ["kpis", "kpi"],
  ["emojis", "emoji"],
  ["taxis", "taxi"],
  ["statuses", "status"],
  ["aliases", "alias"],
  ["viruses", "virus"],
  ["campuses", "campus"],
  ["bonuses", "bonus"],
  ["buses", "bus"],
  ["canvases", "canvas"],
  ["lenses", "lens"],
  ["movies", "movie"],
  ["cookies", "cookie"],
  ["ies", "y"],
  ["quizzes", "quiz"],
  ["matrices", "matrix"],
  ["vertices", "vertex"],
  ["indices", "index"],
  ["caches", "cache"],
  ["niches", "niche"],
  ["faxes", "fax"],
  ["taxes", "tax"],
  ["axes", "axis"],
  ["xes", "x"],
  ["ches", "ch"],
  ["shes", "sh"],
  ["sses", "ss"],
  ["valves", "valve"],
  ["lves", "lf"],
  ["knives", "knife"],
  ["wives", "wife"],
  ["leaves", "leaf"],
  ["thieves", "thief"],
  ["heroes", "hero"],
  ["potatoes", "potato"],
  ["tomatoes", "tomato"],
  ["echoes", "echo"],
  ["analyses", "analysis"],
  ["crises", "crisis"],
  ["theses", "thesis"],
  ["diagnoses", "diagnosis"],
  ["ss", "ss"],
  ["us", "us"],
  ["is", "is"],
  ["s", ""],
];

/** Endings whose plural is not the regular one, or not always. */
const unsureEndings: readonly string[] = [
  ..."fe lf rf tum ium mouse louse man child person foot taxon criterion ese ware media people".split(
    " ",
  ),
  ..."buffalo hero potato tomato volcano quiz matrix vertix vertex indix index matrex".split(" "),
];

/** Words whose plural is not the regular one: those without a plural, and irregular ones. */
const unsureWords: ReadonlySet<string> = new Set(
  [
    "advice aircraft alga art audio baggage bison bream butter carp cattle chateau clothing",
    "coal cod compensation cotton curriculum data deer die djinn domino echo education eland",
    "elk emoji epoch equipment evidence feedback fish flounder flour food furniture gold",
    "goose graffito homework impatience information jedi kin knowledge larva leaf leather",
    "loaf love luggage mackerel management memorandum metadata money moose motto music niveau",
    "numen nutrition offspring oil ox passerby patience plankton plateau pokemon police",
    "polish progress rain recommended related research rice salmon sand sheep silk soap spam staff",
    "sugar swine talent thief tooth toothpaste tornado traffic travel trilby trivia trout",
    "tuna vinegar weather wheat whiting wildebeest wood wool",
  ].flatMap((line) => line.split(" ")),
);

/** The singular of an English word in lower case. */
export function singularOf(word: string): string {
  const found = singularEndings.find(([ending]) => word.endsWith(ending));
  return found ? word.slice(0, word.length - found[0].length) + found[1] : word;
}

/** The plural Laravel gives a word in lower case, or null for one it may have a rule of its own for. */
export function regularPluralOf(word: string): string | null {
  const isUnsure =
    unsureWords.has(word) ||
    /[^s]s$/.test(word) ||
    unsureEndings.some((ending) => word.endsWith(ending));
  if (isUnsure) {
    return null;
  }
  if (/([^aeiouy]|qu)y$/.test(word)) {
    return `${word.slice(0, -1)}ies`;
  }
  return /(x|ch|ss|sh)$/.test(word) ? `${word}es` : `${word}s`;
}

/**
 * The table Laravel takes for a model, `Str::snake(Str::pluralStudly(name))`, or null when the rules
 * here are not sure of it.
 */
export function impliedTableName(modelName: string): string | null {
  const lastWord = /[A-Z]?[^A-Z]*$/.exec(modelName)?.[0] ?? "";
  // A word that is only a capital stays in capitals, and other letters have rules of their own.
  if (!/^[A-Z]?[a-z0-9]*[a-z][a-z0-9]*$/.test(lastWord) || !/^[A-Za-z0-9]+$/.test(modelName)) {
    return null;
  }
  const plural = regularPluralOf(lastWord.toLowerCase());
  if (plural === null) {
    return null;
  }
  const start = modelName.slice(0, modelName.length - lastWord.length);
  const separator = start === "" ? "" : "_";
  return `${snakeName(start)}${separator}${plural}`;
}

/** `order_item` for `OrderItem`, as Laravel's `Str::snake` gives it. */
export function snakeName(name: string): string {
  return name.replace(/(.)(?=[A-Z])/g, "$1_").toLowerCase();
}

/** Names, in lower case, that PHP keeps for itself, and the classes a model file imports. */
const refusedModelNames: ReadonlySet<string> = new Set(
  [
    "abstract and array as bool break callable case catch class clone const continue declare",
    "default die do echo else elseif empty enddeclare endfor endforeach endif endswitch endwhile",
    "eval exit extends false final finally float fn for foreach function global goto if implements",
    "include include_once instanceof insteadof int interface isset iterable list match mixed",
    "namespace never new null object or parent print private protected public readonly require",
    "require_once return self static string switch throw trait true try unset use var void while",
    "xor yield",
    "belongsto hasfactory hasmany hasone hasuuids model",
  ].flatMap((line) => line.split(" ")),
);

/**
 * `OrderItem` for `order_items`: the words in StudlyCase, the last one in the singular. Blueprint
 * takes the same for the model of a key's table, also where PHP has no class of that name.
 */
export function plainModelName(tableName: string): string {
  const isInCapitals = tableName === tableName.toUpperCase();
  const words = (isInCapitals ? tableName.toLowerCase() : tableName)
    .split(/[^\p{Alphabetic}\p{N}]+/u)
    .filter((word) => word !== "");
  const studlyName = words
    .map((word) => {
      const [first = ""] = word;
      return `${first.toUpperCase()}${word.slice(first.length)}`;
    })
    .join("");
  const lastWord = /[A-Z]?[^A-Z]*$/.exec(studlyName)?.[0] ?? "";
  const singular = singularOf(lastWord.toLowerCase());
  // The first letter keeps its case; a word whose singular begins otherwise does not exist.
  const [firstLetter = ""] = lastWord;
  return (
    studlyName.slice(0, studlyName.length - lastWord.length) +
    (lastWord === "" ? "" : `${firstLetter}${[...singular].slice(1).join("")}`)
  );
}

/** The model of a table, by a name PHP takes for a class. */
export function modelNameOf(tableName: string): string {
  const name = plainModelName(tableName);
  return /^(\p{N}|$)/u.test(name) || refusedModelNames.has(name.toLowerCase())
    ? `Table${name}`
    : name;
}

/** The name, or with a number after it when `taken` has its key; the key is taken then. */
export function freeDraftName(
  wanted: string,
  separator: string,
  taken: Set<string>,
  keyOf: (name: string) => string = (name) => name,
): string {
  let name = wanted;
  for (let number = 2; taken.has(keyOf(name)); number++) {
    name = `${wanted}${separator}${number}`;
  }
  taken.add(keyOf(name));
  return name;
}

/**
 * A name as the migrations can take it. Blueprint puts it into PHP between single quotes as it is,
 * and Laravel reads `.`, `->`, ` as ` and `*` as more than a name.
 */
export function takenName(name: string): string {
  const taken = name
    .replace(/->|[.'\\/\p{Cc}]/gu, "_")
    .replace(/ as /gi, "_as_")
    .replace(/^\*$/, "_");
  return taken === "" ? "_" : taken;
}

/** The models of the tables, in their order; `schemaNameOf` gives the schema a table is named with. */
export function draftModels(
  tables: readonly Table[],
  schemaNameOf: (table: Table) => string | undefined,
): Map<Table, DraftModel> {
  const takenModelNames = new Set<string>();
  const takenTableNames = new Set<string>();
  return new Map(
    tables.map((table) => {
      const schemaName = schemaNameOf(table);
      const schemaStart = schemaName ? `${takenName(schemaName)}.` : "";
      const tableName = freeDraftName(
        `${schemaStart}${takenName(table.name)}`,
        "_",
        takenTableNames,
      );
      const ownName = schemaName ? `${schemaName}.${table.name}` : table.name;
      const name = freeDraftName(modelNameOf(table.name), "", takenModelNames, (wanted) =>
        wanted.toLowerCase(),
      );
      return [
        table,
        {
          name,
          tableName,
          namesTable: impliedTableName(name) !== tableName,
          refusedName: ownName === tableName ? null : ownName,
        },
      ];
    }),
  );
}
