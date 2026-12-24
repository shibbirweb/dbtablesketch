// The types a dialect's catalog gives the code editor's autocomplete (CM-06.2).
import type { TypeCatalog } from "@dbtablesketch/core-protocol";

import type { OfferedType } from "./dbml-completions.ts";

export function offeredTypes(catalog: TypeCatalog): OfferedType[] {
  return catalog.types.map(({ name, description, is_listed: isListed = true }) => ({
    name,
    description,
    isListed,
  }));
}
