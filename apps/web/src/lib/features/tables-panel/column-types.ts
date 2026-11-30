// Column types as people read and type them: `varchar(255)`, `decimal(8,2)`, `text[]`,
// `enum('a', 'b')` (CO-03). The canvas gets types already formatted in render data; the Tables
// list formats the full column it reads with `object.get`.
import type { ColumnType } from "@dbtablesketch/core-protocol";

export function formatColumnType(
  type: ColumnType,
  enumNames?: ReadonlyMap<string, string>,
): string {
  const arraySuffix = "[]".repeat(type.array_dims);
  if ("enum_id" in type) {
    return `${enumNames?.get(type.enum_id) ?? "enum"}${arraySuffix}`;
  }
  const values = type.values?.map((value) => `'${value.replaceAll("'", "''")}'`);
  const params = values ?? type.params.map(String);
  return `${type.name}${params.length > 0 ? `(${params.join(", ")})` : ""}${arraySuffix}`;
}
