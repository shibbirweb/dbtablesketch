// The SQL formatter's database and options, remembered in this browser (TL-01.2). The SQL is not.
import type { Dialect, SqlFormatOptions } from "@dbtablesketch/core-protocol";

import {
  browserStorage,
  type PreferencesStorage,
} from "#lib/features/diagrams/saving-preferences.svelte.ts";

import {
  defaultSqlFormatOptions,
  readSqlFormatOptions,
  type AllSqlFormatOptions,
} from "./sql-format-options.ts";
import { toolDialects } from "./tool-pages.ts";

export const sqlFormatterPreferencesStorageKey = "dbtablesketch.sql-formatter";

function readStoredPreferences(storage: PreferencesStorage | null) {
  let stored: { dialect?: unknown; options?: unknown } | null;
  try {
    stored = JSON.parse(storage?.getItem(sqlFormatterPreferencesStorageKey) ?? "null") as {
      dialect?: unknown;
      options?: unknown;
    } | null;
  } catch {
    stored = null;
  }
  return {
    dialect: toolDialects.find((toolDialect) => toolDialect === stored?.dialect) ?? toolDialects[0],
    options: readSqlFormatOptions(stored?.options),
  };
}

export class SqlFormatterPreferences {
  dialect = $state<Dialect>(toolDialects[0]);
  options = $state.raw<AllSqlFormatOptions>(defaultSqlFormatOptions);

  readonly #storage: PreferencesStorage | null;

  constructor(storage: PreferencesStorage | null = browserStorage()) {
    this.#storage = storage;
    const stored = readStoredPreferences(storage);
    this.dialect = stored.dialect;
    this.options = stored.options;
  }

  chooseDialect(dialect: Dialect): void {
    this.dialect = dialect;
    this.#write();
  }

  changeOptions(changes: SqlFormatOptions): void {
    this.options = { ...this.options, ...changes };
    this.#write();
  }

  resetOptions(): void {
    this.changeOptions(defaultSqlFormatOptions);
  }

  #write(): void {
    try {
      this.#storage?.setItem(
        sqlFormatterPreferencesStorageKey,
        JSON.stringify({ dialect: this.dialect, options: this.options }),
      );
    } catch {
      // Storage can be blocked (private windows); the choices then last for this visit only.
    }
  }
}
