// MySQL 8 column types (06-data-model.md, Type catalog). Integer types take `unsigned` and
// `auto_increment` (CO-06.1, CO-08.1), decimal and float types take `unsigned` only (CO-08.1);
// `enum` and `set` keep their values on the column (CO-09, CO-10). MariaDB reads the same list until it gets its own in Phase 2.
import type { TypeCatalog } from "@dbtablesketch/core-protocol";

import { catalogType as type, length, precisionAndScale } from "./catalog-type";

const counting = ["unsigned", "auto_increment"] as const;
const unsignedOnly = ["unsigned"] as const;

export const mysqlCatalog: Omit<TypeCatalog, "dialect"> = {
  types: [
    type("tinyint", "integer", "1-byte integer", { supports: counting }),
    type("smallint", "integer", "2-byte integer", { supports: counting }),
    type("mediumint", "integer", "3-byte integer", { supports: counting }),
    type("int", "integer", "4-byte integer", { aliases: ["integer"], supports: counting }),
    type("bigint", "integer", "8-byte integer", { supports: counting }),
    type("decimal", "decimal", "exact number with fixed digits", {
      aliases: ["numeric", "dec", "fixed"],
      params: precisionAndScale(10, 2),
      supports: unsignedOnly,
    }),
    type("float", "float", "4-byte floating point", { supports: unsignedOnly }),
    type("double", "float", "8-byte floating point", {
      aliases: ["double precision", "real"],
      supports: unsignedOnly,
    }),
    type("bit", "integer", "bit field", { params: length(1) }),
    type("boolean", "boolean", "true or false, stored as tinyint(1)", { aliases: ["bool"] }),
    type("varchar", "string", "variable length, with a limit", {
      aliases: ["character varying"],
      params: length(255, true),
    }),
    type("char", "string", "fixed length, padded", {
      aliases: ["character"],
      params: length(1),
    }),
    type("tinytext", "text", "text up to 255 bytes"),
    type("text", "text", "text up to 64 KB"),
    type("mediumtext", "text", "text up to 16 MB"),
    type("longtext", "text", "text up to 4 GB"),
    type("binary", "binary", "fixed length bytes", { params: length(1) }),
    type("varbinary", "binary", "variable length bytes, with a limit", {
      params: length(255, true),
    }),
    type("tinyblob", "binary", "bytes up to 255"),
    type("blob", "binary", "bytes up to 64 KB"),
    type("mediumblob", "binary", "bytes up to 16 MB"),
    type("longblob", "binary", "bytes up to 4 GB"),
    type("enum", "enum", "one value from a list", { supports: ["values"] }),
    type("set", "set", "any values from a list", { supports: ["values"] }),
    type("date", "date_time", "calendar date"),
    type("datetime", "date_time", "date and time"),
    type("timestamp", "date_time", "date and time, stored as UTC"),
    type("time", "date_time", "time of day"),
    type("year", "date_time", "year"),
    type("json", "json", "JSON document"),
    type("geometry", "spatial", "any shape"),
    type("point", "spatial", "a point"),
    type("linestring", "spatial", "a line"),
    type("polygon", "spatial", "a polygon"),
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
