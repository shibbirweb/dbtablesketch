// The SQL Server column types the design preview's type picker offers when the sample's dialect is
// SQL Server (DB-15.2, CO-07). Same shape as the PostgreSQL list, in the words of the core's
// catalog; types the real picker only finds by searching are not here.
import type { ColumnTypeDefinition } from "./postgresql-types.ts";

const numbers = (
  name: string,
  description: string,
  more: Partial<ColumnTypeDefinition> = {},
): ColumnTypeDefinition => ({ name, group: "numbers", aliases: [], description, ...more });

const text = (
  name: string,
  description: string,
  defaultParams: string,
  aliases: string[],
): ColumnTypeDefinition => ({ name, group: "text", aliases, defaultParams, description });

const dateAndTime = (name: string, description: string): ColumnTypeDefinition => ({
  name,
  group: "dateAndTime",
  aliases: [],
  description,
});

const other = (
  name: string,
  description: string,
  more: Partial<ColumnTypeDefinition> = {},
): ColumnTypeDefinition => ({ name, group: "other", aliases: [], description, ...more });

export const sqlserverTypes: ColumnTypeDefinition[] = [
  numbers("tinyint", "1-byte integer, 0 to 255"),
  numbers("smallint", "2-byte integer"),
  numbers("int", "4-byte integer", { aliases: ["integer"] }),
  numbers("bigint", "8-byte integer"),
  numbers("decimal", "exact number with fixed digits", {
    aliases: ["numeric", "dec"],
    defaultParams: "10,2",
  }),
  numbers("money", "currency amount, 8 bytes, 4 decimals"),
  numbers("smallmoney", "currency amount, 4 bytes, 4 decimals"),
  numbers("float", "8-byte floating point, 4-byte up to float(24)", {
    aliases: ["double precision"],
  }),
  numbers("real", "4-byte floating point"),
  text("nvarchar", "Unicode text, variable length, with a limit or max", "255", [
    "national character varying",
    "national char varying",
  ]),
  text("varchar", "text, variable length, with a limit or max", "255", [
    "character varying",
    "char varying",
  ]),
  text("nchar", "Unicode text, fixed length, padded", "1", ["national character", "national char"]),
  text("char", "text, fixed length, padded", "1", ["character"]),
  dateAndTime("date", "calendar date"),
  dateAndTime("time", "time of day"),
  dateAndTime("datetime2", "date and time, to 100 nanoseconds"),
  dateAndTime("datetimeoffset", "date and time with a time zone offset"),
  dateAndTime("datetime", "date and time, to 3 milliseconds"),
  dateAndTime("smalldatetime", "date and time, to the minute"),
  other("bit", "true or false, stored as 1 or 0"),
  other("uniqueidentifier", "16-byte GUID"),
  other("varbinary", "variable length bytes, with a limit or max", {
    aliases: ["binary varying"],
    defaultParams: "255",
  }),
  other("binary", "fixed length bytes", { defaultParams: "1" }),
  other("xml", "XML document"),
  other("geometry", "shapes on a flat plane"),
];
