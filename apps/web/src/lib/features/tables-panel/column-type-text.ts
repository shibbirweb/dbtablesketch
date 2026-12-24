// Column types as people type them in the type picker (CO-03): `varchar(255)`, `decimal(8,2)`,
// `text[]`, `int8`, read against the dialect's type catalog. Aliases find their type (`int8`
// finds `bigint`, CO-03.1), params are stored as `params` (CO-03.2), brackets as `array_dims`
// (CO-11.1), and a type picked or typed without params gets its default params (`varchar(255)`,
// CO-18.1). A name the catalog does not know is kept as typed, as a custom type (CO-03.3).
import type {
  CatalogType,
  ColumnType,
  TypeAttribute,
  TypeCatalog,
} from "@dbtablesketch/core-protocol";

import { formatColumnType } from "./column-types.ts";

export type TypeGroup = "numbers" | "text" | "dateAndTime" | "other" | "enums";

/** The picker's groups in order; the diagram's named enums come last (CO-09.5). */
export const typeGroups: TypeGroup[] = ["numbers", "text", "dateAndTime", "other", "enums"];

const groupOfFamily: Record<CatalogType["family"], TypeGroup> = {
  integer: "numbers",
  decimal: "numbers",
  float: "numbers",
  string: "text",
  text: "text",
  date_time: "dateAndTime",
  binary: "other",
  boolean: "other",
  json: "other",
  uuid: "other",
  enum: "other",
  set: "other",
  spatial: "other",
  network: "other",
  other: "other",
};

export function typeGroupOf(option: TypeMatch): TypeGroup {
  return option.isNamedEnum ? "enums" : groupOfFamily[option.catalogType.family];
}

/** What the type text says: the name, the params inside the parentheses and the brackets. */
type TypeTextParts = { name: string; params: string[] | null; arrayDims: number };

/** A name in quotes (`"size (old)"`, PostgreSQL) is one piece, whatever it holds. */
const typeTextPattern = /^\s*((?:"(?:[^"]|"")*"|.)*?)\s*(?:\((.*)\))?\s*((?:\[\s*\])*)\s*$/s;

function typeTextParts(typeText: string): TypeTextParts {
  const match = typeTextPattern.exec(typeText) ?? [];
  const name = (match[1] ?? "")
    .trim()
    .replace(/"(?:[^"]|"")*"|\s+/g, (piece) => (piece.startsWith('"') ? piece : " "));
  const paramText = match[2];
  const brackets = match[3] ?? "";
  return {
    name,
    params: paramText === undefined ? null : splitList(paramText),
    arrayDims: (brackets.match(/\[/g) ?? []).length,
  };
}

/** Splits `8, 2` or `'a', 'b'` into items, keeping commas inside quotes. */
export function splitList(text: string): string[] {
  const items: string[] = [];
  let current = "";
  let isQuoted = false;
  for (let position = 0; position < text.length; position++) {
    const character = text[position]!;
    if (character === "'") {
      if (isQuoted && text[position + 1] === "'") {
        current += "''";
        position++;
        continue;
      }
      isQuoted = !isQuoted;
      current += character;
    } else if (character === "," && !isQuoted) {
      items.push(current.trim());
      current = "";
    } else {
      current += character;
    }
  }
  if (current.trim() !== "" || items.length > 0) {
    items.push(current.trim());
  }
  return items.filter((item) => item !== "");
}

/** A list item without its quotes: `'it''s'` gives `it's`. */
function unquote(item: string): string {
  const trimmed = item.trim();
  if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1).replaceAll("''", "'");
  }
  return trimmed;
}

/** The catalog type a name means, by its name or an alias, ignoring case. */
export function findCatalogType(
  catalog: TypeCatalog | null,
  typeName: string,
): CatalogType | undefined {
  const wanted = typeName.trim().toLowerCase().replace(/\s+/g, " ");
  return catalog?.types.find(
    (candidate) => candidate.name === wanted || candidate.aliases.includes(wanted),
  );
}

/** The catalog entry of a column's type; undefined for named enums and custom types. */
export function catalogTypeOf(
  catalog: TypeCatalog | null,
  type: ColumnType,
): CatalogType | undefined {
  return "enum_id" in type ? undefined : findCatalogType(catalog, type.name);
}

/** Whether the column's type takes an attribute (CO-04.1); custom types take none. */
export function typeSupports(
  catalog: TypeCatalog | null,
  type: ColumnType,
  attribute: TypeAttribute,
): boolean {
  return catalogTypeOf(catalog, type)?.supports.includes(attribute) ?? false;
}

/**
 * Reads typed text as a column type: a catalog name or alias becomes the catalog's name, typed
 * params are kept (numbers as numbers, a word the type takes in the catalog's letter case, as in
 * `nvarchar(max)`, DB-15.2), missing params take the catalog's defaults, enum and set
 * params are their values, and brackets count as array dimensions. Empty text gives null.
 */
export function parseTypeText(typeText: string, catalog: TypeCatalog | null): ColumnType | null {
  const parts = typeTextParts(typeText);
  if (parts.name === "") {
    return null;
  }
  const catalogType = findCatalogType(catalog, parts.name);
  const name = catalogType?.name ?? parts.name;
  const arrayDims = parts.arrayDims;
  if (catalogType?.supports.includes("values")) {
    return { name, params: [], array_dims: arrayDims, values: (parts.params ?? []).map(unquote) };
  }
  const typedParams = (parts.params ?? []).map((param, position) => {
    const word = catalogType?.params[position]?.words?.find(
      (candidate) => candidate === param.toLowerCase(),
    );
    if (word !== undefined) {
      return word;
    }
    const number = Number(param);
    return param !== "" && Number.isFinite(number) ? number : unquote(param);
  });
  const defaultParams =
    parts.params === null && catalogType
      ? catalogType.params.flatMap((param) => (param.default === null ? [] : [param.default]))
      : [];
  return {
    name,
    params: typedParams.length > 0 ? typedParams : defaultParams,
    array_dims: arrayDims,
  };
}

/** A column type as the picker shows it; values stay out, the attributes panel edits them. */
export function typeText(type: ColumnType, enumNames?: ReadonlyMap<string, string>): string {
  if ("name" in type && type.values) {
    return `${type.name}${"[]".repeat(type.array_dims)}`;
  }
  return formatColumnType(type, enumNames);
}

/** The text a picked type puts in the field: typed params and brackets are kept. */
export function typeTextForPick(catalogType: CatalogType, typedText: string): string {
  const parts = typeTextParts(typedText);
  const isSameType =
    parts.name !== "" &&
    (parts.name.toLowerCase() === catalogType.name ||
      catalogType.aliases.includes(parts.name.toLowerCase()));
  const keptParams = isSameType || parts.params !== null ? parts.params : null;
  const defaults = catalogType.params.flatMap((param) =>
    param.default === null ? [] : [String(param.default)],
  );
  const params = catalogType.supports.includes("values") ? null : (keptParams ?? defaults);
  const paramText = params && params.length > 0 ? `(${params.join(",")})` : "";
  return `${catalogType.name}${paramText}${"[]".repeat(parts.arrayDims)}`;
}

/** The default params a catalog type shows in the picker: `(255)`, `(10,2)`. */
export function defaultParamText(catalogType: CatalogType): string {
  const defaults = catalogType.params.flatMap((param) =>
    param.default === null ? [] : [String(param.default)],
  );
  return defaults.length > 0 ? `(${defaults.join(",")})` : "";
}

/**
 * A type the picker offers: a catalog type, or one of the diagram's named enums (PostgreSQL,
 * CO-09.5) dressed as one, with its values as the description.
 */
export type TypeMatch = { catalogType: CatalogType; matchedAlias?: string; isNamedEnum?: boolean };

/** A named enum for the picker: its name and the line it shows beside it. */
export type NamedEnumChoice = { name: string; description: string };

function namedEnumType(namedEnum: NamedEnumChoice): CatalogType {
  return {
    name: namedEnum.name,
    aliases: [],
    params: [],
    family: "enum",
    supports: [],
    description: namedEnum.description,
  };
}

/**
 * Catalog types and the diagram's named enums matching what was typed, best first: an exact name
 * or alias, then names and aliases that start with it, then those that contain it. Empty text
 * lists every type but the search only ones (`is_listed: false`), so the unfiltered list is the
 * design preview's (decision D4 of the dialect criteria plan).
 */
export function matchingTypes(
  catalog: TypeCatalog | null,
  typedText: string,
  namedEnums: NamedEnumChoice[] = [],
): TypeMatch[] {
  const types: TypeMatch[] = [
    ...(catalog?.types ?? []).map((catalogType) => ({ catalogType })),
    ...namedEnums.map((namedEnum) => ({
      catalogType: namedEnumType(namedEnum),
      isNamedEnum: true,
    })),
  ];
  const search = typeTextParts(typedText).name.toLowerCase();
  if (search === "") {
    return types.filter(({ catalogType }) => catalogType.is_listed !== false);
  }
  const ranked = types.flatMap(({ catalogType, isNamedEnum }) => {
    const names = [catalogType.name.toLowerCase(), ...catalogType.aliases];
    const exact = names.find((name) => name === search);
    const prefix = names.find((name) => name.startsWith(search));
    const contained = names.find((name) => name.includes(search));
    const matchedName = exact ?? prefix ?? contained;
    if (!matchedName) {
      return [];
    }
    const rank = exact ? 0 : prefix ? 1 : 2;
    const matchedAlias = matchedName === names[0] ? undefined : matchedName;
    return [{ catalogType, matchedAlias, rank, isNamedEnum }];
  });
  return ranked
    .sort((first, second) => first.rank - second.rank)
    .map(({ catalogType, matchedAlias, isNamedEnum }) => ({
      catalogType,
      matchedAlias,
      ...(isNamedEnum ? { isNamedEnum } : {}),
    }));
}
