// The MySQL column types the design preview's type picker offers when the sample's dialect is
// MySQL (feature 4, the dialect switch in the status bar). Same shape as the PostgreSQL list;
// `enum` and `set` keep their values on the column.
import type { ColumnTypeDefinition } from "./postgresql-types.ts";

export const mysqlTypes: ColumnTypeDefinition[] = [
  { name: "tinyint", group: "numbers", aliases: [], description: "1-byte integer" },
  { name: "smallint", group: "numbers", aliases: [], description: "2-byte integer" },
  { name: "mediumint", group: "numbers", aliases: [], description: "3-byte integer" },
  { name: "int", group: "numbers", aliases: ["integer"], description: "4-byte integer" },
  { name: "bigint", group: "numbers", aliases: [], description: "8-byte integer" },
  {
    name: "decimal",
    group: "numbers",
    aliases: ["numeric", "dec"],
    defaultParams: "10,2",
    description: "exact number with fixed digits",
  },
  { name: "float", group: "numbers", aliases: [], description: "4-byte floating point" },
  { name: "double", group: "numbers", aliases: ["real"], description: "8-byte floating point" },
  { name: "bit", group: "numbers", aliases: [], defaultParams: "1", description: "bit field" },
  {
    name: "varchar",
    group: "text",
    aliases: [],
    defaultParams: "255",
    description: "text up to a length",
  },
  {
    name: "char",
    group: "text",
    aliases: [],
    defaultParams: "1",
    description: "fixed-length text",
  },
  { name: "tinytext", group: "text", aliases: [], description: "text up to 255 bytes" },
  { name: "text", group: "text", aliases: [], description: "text up to 64 KB" },
  { name: "mediumtext", group: "text", aliases: [], description: "text up to 16 MB" },
  { name: "longtext", group: "text", aliases: [], description: "text up to 4 GB" },
  { name: "date", group: "dateAndTime", aliases: [], description: "calendar date" },
  { name: "time", group: "dateAndTime", aliases: [], description: "time of day" },
  { name: "datetime", group: "dateAndTime", aliases: [], description: "date and time" },
  {
    name: "timestamp",
    group: "dateAndTime",
    aliases: [],
    description: "date and time, stored as UTC",
  },
  { name: "year", group: "dateAndTime", aliases: [], description: "4-digit year" },
  { name: "boolean", group: "other", aliases: ["bool"], description: "tinyint(1), true or false" },
  { name: "json", group: "other", aliases: [], description: "JSON document" },
  { name: "binary", group: "other", aliases: [], defaultParams: "16", description: "fixed bytes" },
  { name: "varbinary", group: "other", aliases: [], defaultParams: "255", description: "bytes" },
  { name: "blob", group: "other", aliases: ["bytea"], description: "binary data" },
  { name: "enum", group: "other", aliases: [], description: "one value from this column's list" },
  { name: "set", group: "other", aliases: [], description: "any values from this column's list" },
];
