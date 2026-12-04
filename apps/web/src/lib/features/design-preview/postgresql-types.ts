// The PostgreSQL column types the design preview's type picker offers (CO-03). In Phase 1 the
// core's dialect registry supplies the list per dialect; this is the shape the picker is built
// for: a name, the aliases it is also known by, default parameters and a short description.
export type ColumnTypeGroup = "numbers" | "text" | "dateAndTime" | "other" | "enums";

export type ColumnTypeDefinition = {
  name: string;
  group: ColumnTypeGroup;
  /** Other names for the same type; typing one finds it (`int8` finds `bigint`). */
  aliases: string[];
  /** Parameters filled in when the type is picked, as in `varchar(255)`. */
  defaultParams?: string;
  description: string;
};

export const columnTypeGroups: ColumnTypeGroup[] = [
  "numbers",
  "text",
  "dateAndTime",
  "other",
  "enums",
];

export const postgresqlTypes: ColumnTypeDefinition[] = [
  { name: "smallint", group: "numbers", aliases: ["int2"], description: "2-byte integer" },
  { name: "integer", group: "numbers", aliases: ["int", "int4"], description: "4-byte integer" },
  { name: "bigint", group: "numbers", aliases: ["int8"], description: "8-byte integer" },
  {
    name: "decimal",
    group: "numbers",
    aliases: ["numeric"],
    defaultParams: "10,2",
    description: "exact number with fixed digits",
  },
  { name: "real", group: "numbers", aliases: ["float4"], description: "4-byte floating point" },
  {
    name: "double precision",
    group: "numbers",
    aliases: ["float8", "double"],
    description: "8-byte floating point",
  },
  {
    name: "smallserial",
    group: "numbers",
    aliases: ["serial2"],
    description: "auto 2-byte integer",
  },
  { name: "serial", group: "numbers", aliases: ["serial4"], description: "auto 4-byte integer" },
  { name: "bigserial", group: "numbers", aliases: ["serial8"], description: "auto 8-byte integer" },
  { name: "money", group: "numbers", aliases: [], description: "currency amount" },
  {
    name: "varchar",
    group: "text",
    aliases: ["character varying"],
    defaultParams: "255",
    description: "variable length, with a limit",
  },
  {
    name: "char",
    group: "text",
    aliases: ["character", "bpchar"],
    defaultParams: "1",
    description: "fixed length, padded",
  },
  { name: "text", group: "text", aliases: [], description: "variable length, no limit" },
  { name: "date", group: "dateAndTime", aliases: [], description: "calendar date" },
  { name: "time", group: "dateAndTime", aliases: [], description: "time of day" },
  { name: "timetz", group: "dateAndTime", aliases: [], description: "time of day with time zone" },
  { name: "timestamp", group: "dateAndTime", aliases: [], description: "date and time" },
  {
    name: "timestamptz",
    group: "dateAndTime",
    aliases: ["timestamp with time zone"],
    description: "date and time with time zone",
  },
  { name: "interval", group: "dateAndTime", aliases: [], description: "time span" },
  { name: "boolean", group: "other", aliases: ["bool"], description: "true or false" },
  { name: "uuid", group: "other", aliases: [], description: "universally unique id" },
  { name: "jsonb", group: "other", aliases: [], description: "binary JSON, indexable" },
  { name: "json", group: "other", aliases: [], description: "JSON text" },
  { name: "bytea", group: "other", aliases: ["binary", "blob"], description: "binary data" },
  { name: "inet", group: "other", aliases: [], description: "IP address" },
  { name: "cidr", group: "other", aliases: [], description: "IP network" },
  { name: "macaddr", group: "other", aliases: [], description: "MAC address" },
  { name: "xml", group: "other", aliases: [], description: "XML document" },
  { name: "tsvector", group: "other", aliases: [], description: "full-text search document" },
  { name: "point", group: "other", aliases: [], description: "a point on a plane" },
  {
    name: "enum",
    group: "other",
    aliases: [],
    description: "a new named list of values, shared by the columns that pick it",
  },
];

/** The type name without parameters or an array suffix: `varchar(255)[]` gives `varchar`. */
export function baseTypeName(typeText: string): string {
  return typeText
    .trim()
    .toLowerCase()
    .replace(/\[\]$/, "")
    .replace(/\s*\(.*\)$/, "")
    .trim();
}

/** The type the text names (by name or alias), if it is a known type. */
export function knownColumnType(
  typeText: string,
  types: ColumnTypeDefinition[] = postgresqlTypes,
): ColumnTypeDefinition | undefined {
  const baseName = baseTypeName(typeText);
  return types.find(
    (columnType) => columnType.name === baseName || columnType.aliases.includes(baseName),
  );
}

/**
 * Types matching what was typed, best first: an exact name or alias, then names and aliases
 * that start with it, then those that contain it. Empty text lists every type.
 */
export function matchingColumnTypes(
  typeText: string,
  types: ColumnTypeDefinition[] = postgresqlTypes,
): { columnType: ColumnTypeDefinition; matchedAlias?: string }[] {
  const search = baseTypeName(typeText);
  if (search === "") {
    return types.map((columnType) => ({ columnType }));
  }
  const ranked = types.flatMap((columnType) => {
    const names = [columnType.name, ...columnType.aliases];
    const exact = names.find((name) => name === search);
    const prefix = names.find((name) => name.startsWith(search));
    const contained = names.find((name) => name.includes(search));
    const matchedName = exact ?? prefix ?? contained;
    if (!matchedName) {
      return [];
    }
    const rank = exact ? 0 : prefix ? 1 : 2;
    const matchedAlias = matchedName === columnType.name ? undefined : matchedName;
    return [{ columnType, matchedAlias, rank }];
  });
  return ranked
    .sort((first, second) => first.rank - second.rank)
    .map(({ columnType, matchedAlias }) => ({ columnType, matchedAlias }));
}

/** The text a picked type puts in the field: typed parameters are kept, else the defaults. */
export function typeTextFor(columnType: ColumnTypeDefinition, typedText: string): string {
  const typedParams = /\((.*)\)/.exec(typedText)?.[1];
  const isArray = typedText.trim().endsWith("[]");
  const params = typedParams ?? columnType.defaultParams;
  return `${columnType.name}${params ? `(${params})` : ""}${isArray ? "[]" : ""}`;
}
