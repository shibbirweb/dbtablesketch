// PostgreSQL column types (06-data-model.md, Type catalog), started from the design preview's
// list. Integer types take `auto_increment`, exported as an identity column (CO-06.2); every
// type but the serials takes array brackets (CO-11.1). Picking `enum` in the editor makes a named
// enum type (CO-09.5), exported as a `CREATE TYPE ... AS ENUM` (CO-09.2); a column that holds
// its own values is exported the same way.
import type { TypeCatalog } from "@dbtablesketch/core-protocol";

import { catalogType as type, length, precisionAndScale } from "./catalog-type";

const counting = ["auto_increment", "array"] as const;
const array = ["array"] as const;

export const postgresqlCatalog: Omit<TypeCatalog, "dialect"> = {
  types: [
    type("smallint", "integer", "2-byte integer", { aliases: ["int2"], supports: counting }),
    type("integer", "integer", "4-byte integer", { aliases: ["int", "int4"], supports: counting }),
    type("bigint", "integer", "8-byte integer", { aliases: ["int8"], supports: counting }),
    type("decimal", "decimal", "exact number with fixed digits", {
      aliases: ["numeric"],
      params: precisionAndScale(10, 2),
      supports: array,
    }),
    type("real", "float", "4-byte floating point", { aliases: ["float4"], supports: array }),
    type("double precision", "float", "8-byte floating point", {
      aliases: ["float8", "double", "float"],
      supports: array,
    }),
    type("smallserial", "integer", "auto 2-byte integer", { aliases: ["serial2"] }),
    type("serial", "integer", "auto 4-byte integer", { aliases: ["serial4"] }),
    type("bigserial", "integer", "auto 8-byte integer", { aliases: ["serial8"] }),
    type("money", "decimal", "currency amount", { supports: array }),
    type("varchar", "string", "variable length, with a limit", {
      aliases: ["character varying"],
      params: length(255),
      supports: array,
    }),
    type("char", "string", "fixed length, padded", {
      aliases: ["character", "bpchar"],
      params: length(1),
      supports: array,
    }),
    type("text", "text", "variable length, no limit", { supports: array }),
    type("date", "date_time", "calendar date", { supports: array }),
    type("time", "date_time", "time of day", {
      aliases: ["time without time zone"],
      supports: array,
    }),
    type("timetz", "date_time", "time of day with time zone", {
      aliases: ["time with time zone"],
      supports: array,
    }),
    type("timestamp", "date_time", "date and time", {
      aliases: ["timestamp without time zone"],
      supports: array,
    }),
    type("timestamptz", "date_time", "date and time with time zone", {
      aliases: ["timestamp with time zone"],
      supports: array,
    }),
    type("interval", "date_time", "time span", { supports: array }),
    type("boolean", "boolean", "true or false", { aliases: ["bool"], supports: array }),
    type("uuid", "uuid", "universally unique id", { supports: array }),
    type("jsonb", "json", "binary JSON, indexable", { supports: array }),
    type("json", "json", "JSON text", { supports: array }),
    type("bytea", "binary", "binary data", { supports: array }),
    type("inet", "network", "IP address", { supports: array }),
    type("cidr", "network", "IP network", { supports: array }),
    type("macaddr", "network", "MAC address", { supports: array }),
    type("xml", "other", "XML document", { supports: array }),
    type("tsvector", "other", "full-text search document", { supports: array }),
    type("point", "spatial", "a point on a plane", { supports: array }),
    // Last, as the design preview lists it: the picker's Enums group follows it (CO-09.5).
    type("enum", "enum", "a new named list of values, shared by the columns that pick it", {
      supports: ["values", "array"],
    }),
  ],
  functions: [
    "now",
    "current_timestamp",
    "current_date",
    "current_time",
    "localtime",
    "localtimestamp",
    "clock_timestamp",
    "statement_timestamp",
    "transaction_timestamp",
    "gen_random_uuid",
    "uuid_generate_v4",
    "uuid_generate_v1",
    "nextval",
  ],
};
