// Small builders for catalog entries, so each dialect's list reads as one line per type.
import type {
  CatalogType,
  TypeAttribute,
  TypeFamily,
  TypeParam,
} from "@dbtablesketch/core-protocol";

export function catalogType(
  name: string,
  family: TypeFamily,
  description: string,
  options: {
    aliases?: string[];
    params?: TypeParam[];
    supports?: readonly TypeAttribute[];
    is_listed?: boolean;
  } = {},
): CatalogType {
  return {
    name,
    aliases: options.aliases ?? [],
    params: options.params ?? [],
    family,
    supports: [...(options.supports ?? [])],
    description,
    ...(options.is_listed === false ? { is_listed: false } : {}),
  };
}

/** A search only type (`is_listed: false`): the picker shows it only when typed text matches it. */
export function searchOnlyType(
  name: string,
  family: TypeFamily,
  description: string,
  options: { aliases?: string[]; params?: TypeParam[]; supports?: readonly TypeAttribute[] } = {},
): CatalogType {
  return catalogType(name, family, description, { ...options, is_listed: false });
}

/**
 * One length parameter with its default (`varchar(255)`, `char(1)`, CO-18.1); null when the type
 * has no default length (`varbit` without one has no limit).
 */
export function length(defaultLength: number | null, isRequired = false): TypeParam[] {
  return [{ name: "length", required: isRequired, default: defaultLength }];
}

/** A length that may also be the word `max` (SQL Server's `nvarchar(max)`, DB-15.2). */
export function lengthOrMax(defaultLength: number): TypeParam[] {
  return [{ name: "length", required: false, default: defaultLength, words: ["max"] }];
}

/** One precision without a default (`datetime2` without one has the most digits). */
export function optionalPrecision(): TypeParam[] {
  return [{ name: "precision", required: false, default: null }];
}

export function precisionAndScale(precision: number, scale: number): TypeParam[] {
  return [
    { name: "precision", required: false, default: precision },
    { name: "scale", required: false, default: scale },
  ];
}
