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
  } = {},
): CatalogType {
  return {
    name,
    aliases: options.aliases ?? [],
    params: options.params ?? [],
    family,
    supports: [...(options.supports ?? [])],
    description,
  };
}

/** One length parameter with its default (`varchar(255)`, `char(1)`, CO-18.1). */
export function length(defaultLength: number, isRequired = false): TypeParam[] {
  return [{ name: "length", required: isRequired, default: defaultLength }];
}

export function precisionAndScale(precision: number, scale: number): TypeParam[] {
  return [
    { name: "precision", required: false, default: precision },
    { name: "scale", required: false, default: scale },
  ];
}
