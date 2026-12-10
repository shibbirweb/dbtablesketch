// MySQL 8 column types (06-data-model.md, Type catalog). Integer types take `unsigned` and
// `auto_increment` (CO-06.1, CO-08.1), decimal and float types take `unsigned` only (CO-08.1);
// `enum` and `set` keep their values on the column (CO-09, CO-10). MariaDB reads the same list until it gets its own in Phase 2.
// The types beyond the design preview's list are search only (decision D4 of the dialect criteria
// plan), so the picker's unfiltered list stays the preview's; with them the catalog holds every
// type of MySQL's Data Types chapter (DB-06.2). Aliases include the other vendors' names MySQL
// maps (`int8`, `float8`, `long varchar`), except `serial`, which also sets attributes, and
// `long`, which would put `mediumtext` before `longtext` when `long` is typed.
import type { TypeCatalog } from "@dbtablesketch/core-protocol";

import {
  catalogType as type,
  length,
  precisionAndScale,
  searchOnlyType as searchOnly,
} from "./catalog-type";

const counting = ["unsigned", "auto_increment"] as const;
const unsignedOnly = ["unsigned"] as const;

export const mysqlCatalog: Omit<TypeCatalog, "dialect"> = {
  types: [
    type("tinyint", "integer", "1-byte integer", { aliases: ["int1"], supports: counting }),
    type("smallint", "integer", "2-byte integer", { aliases: ["int2"], supports: counting }),
    type("mediumint", "integer", "3-byte integer", {
      aliases: ["int3", "middleint"],
      supports: counting,
    }),
    type("int", "integer", "4-byte integer", { aliases: ["integer", "int4"], supports: counting }),
    type("bigint", "integer", "8-byte integer", { aliases: ["int8"], supports: counting }),
    type("decimal", "decimal", "exact number with fixed digits", {
      aliases: ["numeric", "dec", "fixed"],
      params: precisionAndScale(10, 2),
      supports: unsignedOnly,
    }),
    type("float", "float", "4-byte floating point", {
      aliases: ["float4"],
      supports: unsignedOnly,
    }),
    type("double", "float", "8-byte floating point", {
      aliases: ["double precision", "real", "float8"],
      supports: unsignedOnly,
    }),
    type("bit", "integer", "bit field", { params: length(1) }),
    type("boolean", "boolean", "true or false, stored as tinyint(1)", { aliases: ["bool"] }),
    type("varchar", "string", "variable length, with a limit", {
      aliases: ["character varying", "nvarchar", "national varchar", "nchar varchar"],
      params: length(255, true),
    }),
    type("char", "string", "fixed length, padded", {
      aliases: ["character", "nchar", "national char"],
      params: length(1),
    }),
    type("tinytext", "text", "text up to 255 bytes"),
    type("text", "text", "text up to 64 KB"),
    type("mediumtext", "text", "text up to 16 MB", { aliases: ["long varchar"] }),
    type("longtext", "text", "text up to 4 GB"),
    type("binary", "binary", "fixed length bytes", { params: length(1) }),
    type("varbinary", "binary", "variable length bytes, with a limit", {
      params: length(255, true),
    }),
    searchOnly("tinyblob", "binary", "bytes up to 255"),
    type("blob", "binary", "bytes up to 64 KB"),
    searchOnly("mediumblob", "binary", "bytes up to 16 MB", { aliases: ["long varbinary"] }),
    searchOnly("longblob", "binary", "bytes up to 4 GB"),
    type("enum", "enum", "one value from a list", { supports: ["values"] }),
    type("set", "set", "any values from a list", { supports: ["values"] }),
    type("date", "date_time", "calendar date"),
    type("datetime", "date_time", "date and time"),
    type("timestamp", "date_time", "date and time, stored as UTC"),
    type("time", "date_time", "time of day"),
    type("year", "date_time", "year"),
    type("json", "json", "JSON document"),
    searchOnly("geometry", "spatial", "any shape"),
    searchOnly("point", "spatial", "a point"),
    searchOnly("linestring", "spatial", "a line"),
    searchOnly("polygon", "spatial", "a polygon"),
    searchOnly("multipoint", "spatial", "a collection of points"),
    searchOnly("multilinestring", "spatial", "a collection of lines"),
    searchOnly("multipolygon", "spatial", "a collection of polygons"),
    searchOnly("geometrycollection", "spatial", "a collection of any shapes", {
      aliases: ["geomcollection"],
    }),
    searchOnly("vector", "other", "list of 4-byte floats, for embeddings (MySQL 9)", {
      params: length(2048),
    }),
  ],
  functions: [
    "current_timestamp",
    "now",
    "current_date",
    "curdate",
    "current_time",
    "curtime",
    "localtime",
    "localtimestamp",
    "utc_timestamp",
    "uuid",
  ],
};
