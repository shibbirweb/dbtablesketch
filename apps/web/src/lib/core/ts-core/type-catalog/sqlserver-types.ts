// SQL Server column types (DB-15.2), from Microsoft's Data types (Transact-SQL) and the page of each
// type (https://learn.microsoft.com/en-us/sql/t-sql/data-types/data-types-transact-sql, read
// 2026-12-23). The types that take `auto_increment` and `identity` are those that can be an
// identity column, which has both; `decimal` can when its scale is 0. `cursor` and `table` are types of variables, not of columns,
// so they are not here. The older types and those few columns use are search only.
import type { TypeCatalog } from "@dbtablesketch/core-protocol";

import {
  catalogType as type,
  length,
  lengthOrMax,
  optionalPrecision,
  precisionAndScale,
  searchOnlyType as searchOnly,
} from "./catalog-type";

const counting = ["auto_increment", "identity"] as const;

export const sqlserverCatalog: Omit<TypeCatalog, "dialect"> = {
  types: [
    type("tinyint", "integer", "1-byte integer, 0 to 255", { supports: counting }),
    type("smallint", "integer", "2-byte integer", { supports: counting }),
    type("int", "integer", "4-byte integer", { aliases: ["integer"], supports: counting }),
    type("bigint", "integer", "8-byte integer", { supports: counting }),
    type("decimal", "decimal", "exact number with fixed digits", {
      aliases: ["numeric", "dec"],
      params: precisionAndScale(10, 2),
      supports: counting,
    }),
    type("bit", "boolean", "true or false, stored as 1 or 0"),
    type("money", "decimal", "currency amount, 8 bytes, 4 decimals"),
    type("smallmoney", "decimal", "currency amount, 4 bytes, 4 decimals"),
    type("float", "float", "8-byte floating point, 4-byte up to float(24)", {
      aliases: ["double precision"],
      params: optionalPrecision(),
    }),
    type("real", "float", "4-byte floating point"),
    type("nvarchar", "string", "Unicode text, variable length, with a limit or max", {
      aliases: ["national character varying", "national char varying"],
      params: lengthOrMax(255),
    }),
    type("varchar", "string", "text, variable length, with a limit or max", {
      aliases: ["character varying", "char varying"],
      params: lengthOrMax(255),
    }),
    type("nchar", "string", "Unicode text, fixed length, padded", {
      aliases: ["national character", "national char"],
      params: length(1),
    }),
    type("char", "string", "text, fixed length, padded", {
      aliases: ["character"],
      params: length(1),
    }),
    type("date", "date_time", "calendar date"),
    type("time", "date_time", "time of day", { params: optionalPrecision() }),
    type("datetime2", "date_time", "date and time, to 100 nanoseconds", {
      params: optionalPrecision(),
    }),
    type("datetimeoffset", "date_time", "date and time with a time zone offset", {
      params: optionalPrecision(),
    }),
    type("datetime", "date_time", "date and time, to 3 milliseconds"),
    type("smalldatetime", "date_time", "date and time, to the minute"),
    type("uniqueidentifier", "uuid", "16-byte GUID"),
    type("varbinary", "binary", "variable length bytes, with a limit or max", {
      aliases: ["binary varying"],
      params: lengthOrMax(255),
    }),
    type("binary", "binary", "fixed length bytes", { params: length(1) }),
    type("xml", "other", "XML document"),
    searchOnly("text", "text", "long text, will be removed by Microsoft, use varchar(max)"),
    searchOnly(
      "ntext",
      "text",
      "long Unicode text, will be removed by Microsoft, use nvarchar(max)",
      { aliases: ["national text"] },
    ),
    searchOnly("image", "binary", "long bytes, will be removed by Microsoft, use varbinary(max)"),
    searchOnly(
      "rowversion",
      "binary",
      "a counter that changes with each write to the row, not a time",
      { aliases: ["timestamp"] },
    ),
    searchOnly("sql_variant", "other", "a value of almost any other type"),
    searchOnly("hierarchyid", "other", "a position in a tree"),
    searchOnly("geometry", "spatial", "shapes on a flat plane"),
    searchOnly("geography", "spatial", "shapes on the round earth"),
    searchOnly("json", "json", "JSON document (SQL Server 2025)"),
    searchOnly("vector", "other", "list of floats, for embeddings (SQL Server 2025)", {
      params: length(1998, true),
    }),
  ],
  // Each one may be a column's default; `newsequentialid` only there.
  functions: [
    "getdate",
    "getutcdate",
    "sysdatetime",
    "sysutcdatetime",
    "sysdatetimeoffset",
    "current_timestamp",
    "newid",
    "newsequentialid",
    "suser_sname",
  ],
};
