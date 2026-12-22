// SQLite column types (DB-10.2): one type per storage class, then the common names SQLite accepts.
// SQLite reads any type name by its affinity (`sqlite-affinity.ts`), so every description ends
// with the affinity the name gives, and a name that is not listed is not unknown (DB-10.3).
import type { TypeCatalog } from "@dbtablesketch/core-protocol";

import { catalogType as type, length, precisionAndScale } from "./catalog-type";

export const sqliteCatalog: Omit<TypeCatalog, "dialect"> = {
  types: [
    type("integer", "integer", "whole number of up to 8 bytes, integer affinity", {
      supports: ["auto_increment"],
    }),
    type("real", "float", "8-byte floating point, real affinity"),
    type("text", "text", "text of any length, text affinity"),
    type("blob", "binary", "bytes, stored as given, blob affinity"),
    type("numeric", "decimal", "whole or fractional number, numeric affinity", {
      params: precisionAndScale(10, 2),
    }),
    type("int", "integer", "whole number of up to 8 bytes, integer affinity"),
    type("bigint", "integer", "whole number of up to 8 bytes, integer affinity"),
    type("varchar", "string", "text, the limit is not enforced, text affinity", {
      params: length(255),
    }),
    type("boolean", "boolean", "true or false, stored as 1 or 0, numeric affinity", {
      aliases: ["bool"],
    }),
    type("date", "date_time", "calendar date, numeric affinity"),
    type("datetime", "date_time", "date and time, numeric affinity"),
    type("decimal", "decimal", "number, the digits are not enforced, numeric affinity", {
      params: precisionAndScale(10, 2),
    }),
    type("double", "float", "8-byte floating point, real affinity", {
      aliases: ["double precision"],
    }),
    type("float", "float", "8-byte floating point, real affinity"),
  ],
  // Each one works as `DEFAULT (...)` in SQLite. `randomblob`, `hex` and `lower` need an argument:
  // the list only tells an expression from text as a default is typed, it never writes a name.
  functions: [
    "current_timestamp",
    "current_date",
    "current_time",
    "datetime",
    "date",
    "time",
    "unixepoch",
    "random",
    "randomblob",
    "hex",
    "lower",
  ],
};
