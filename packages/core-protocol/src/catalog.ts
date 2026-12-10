// The type catalog (06-data-model.md, Type catalog): one list of column types per dialect,
// built into the core and read with `catalog.get` (09-core-interface.md, Catalog). The type
// picker (CO-03), the attributes panel (CO-04), default value badges (CO-05) and the
// `unknown_type` warning use it.
import type { Dialect } from "./model";

/** What a type is, used to convert types between dialects and to read default values. */
export type TypeFamily =
  | "integer"
  | "decimal"
  | "float"
  | "string"
  | "text"
  | "binary"
  | "boolean"
  | "date_time"
  | "json"
  | "uuid"
  | "enum"
  | "set"
  | "spatial"
  | "network"
  | "other";

/**
 * Column attributes a type can take: `unsigned` (CO-08), `auto_increment` (CO-06), `identity`
 * (CO-07), `array` (CO-11) and `values`, the inline values of an enum or set (CO-09, CO-10).
 */
export type TypeAttribute = "unsigned" | "auto_increment" | "identity" | "array" | "values";

/** A type parameter; `default` is filled in when the type is picked without one (CO-18.1). */
export type TypeParam = { name: string; required: boolean; default: number | null };

export type CatalogType = {
  /** The name the core stores and exports: `varchar`, `bigint`, `double precision`. */
  name: string;
  /** Other names for the same type; typing one finds it (`int8` finds `bigint`). */
  aliases: string[];
  params: TypeParam[];
  family: TypeFamily;
  supports: TypeAttribute[];
  /** A short English description for the picker. */
  description: string;
  /**
   * False for a search only type: the type picker shows it only when the typed text matches its
   * name or an alias, so the unfiltered list stays the design preview's. Left out means listed.
   */
  is_listed?: boolean;
};

export type TypeCatalog = {
  dialect: Dialect;
  types: CatalogType[];
  /**
   * Functions a default value may call, lowercase and without parentheses (`now`,
   * `current_timestamp`): a default naming one is an expression (CO-05.1).
   */
  functions: string[];
};
