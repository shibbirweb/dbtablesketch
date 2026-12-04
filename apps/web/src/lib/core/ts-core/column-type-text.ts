// A column type as people read it, in the design preview's form: `char(36)`, `decimal(19,2)`,
// `text[]`, an enum's name. The dialect switch's report and the `unknown_type` warning use it.
import type { ColumnType, Id } from "@dbtablesketch/core-protocol";

/** The type's text; a named enum reads as its name, looked up in `enumNames`. */
export function columnTypeText(type: ColumnType, enumNames: ReadonlyMap<Id, string>): string {
  const arraySuffix = "[]".repeat(type.array_dims);
  if ("enum_id" in type) {
    return `${enumNames.get(type.enum_id) ?? "enum"}${arraySuffix}`;
  }
  const params = type.params.length > 0 ? `(${type.params.join(",")})` : "";
  return `${type.name}${params}${arraySuffix}`;
}
