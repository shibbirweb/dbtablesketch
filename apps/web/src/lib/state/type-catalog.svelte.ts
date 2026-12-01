// The open diagram's type catalog (`catalog.get`, 06-data-model.md, Type catalog): the column
// types the picker offers (CO-03), the attributes each type takes (CO-04) and the functions a
// default value may call (CO-05). Loaded once per dialect and shared through context.
import type { Dialect, TypeCatalog } from "@dbtablesketch/core-protocol";
import { getContext, setContext } from "svelte";

import type { CoreSession } from "./core-session.svelte.ts";

const contextKey = Symbol("type-catalog");

export class TypeCatalogState {
  catalog = $state.raw<TypeCatalog | null>(null);

  /** Loads the catalog of a dialect, unless it is the one already loaded. */
  async load(session: CoreSession, dialect: Dialect): Promise<void> {
    if (this.catalog?.dialect === dialect) {
      return;
    }
    try {
      this.catalog = await session.typeCatalog(dialect);
    } catch {
      // A core without a catalog: the picker offers no types and every name is kept as typed.
      this.catalog = null;
    }
  }
}

export function provideTypeCatalog(catalog: TypeCatalogState): TypeCatalogState {
  return setContext(contextKey, catalog);
}

export function useTypeCatalog(): TypeCatalogState {
  return getContext<TypeCatalogState>(contextKey);
}
