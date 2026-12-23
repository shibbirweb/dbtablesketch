// The options of a call in a Rails `schema.rb` (`null: false, limit: 50`), read by name. What
// nobody asked for, and what has a value that cannot be read, is left out with a line in the
// import log (IM-10.3).
import type { SqlSchemaBuilder } from "../sql/sql-schema-builder";
import type { RubyPair, RubyValue } from "./ruby-calls";

/** The text of a name, written as a text or a symbol. */
export function nameOf(value: RubyValue | undefined): string | null {
  return value?.kind === "text" || value?.kind === "symbol" ? value.value : null;
}

/** One name or a list of them; null for anything else, and for an empty list. */
export function namesOf(value: RubyValue | undefined): string[] | null {
  if (value?.kind !== "list") {
    const name = nameOf(value);
    return name === null ? null : [name];
  }
  const names = value.values.flatMap((listed) => nameOf(listed) ?? []);
  return names.length === value.values.length && names.length > 0 ? names : null;
}

/** The last value of the key, as Ruby has it when a key is written twice. */
export const valueIn = (pairs: readonly RubyPair[], key: string): RubyValue | undefined =>
  pairs.findLast((pair) => pair.key === key)?.value;

export class RailsOptions {
  private readonly askedFor = new Set<string>();

  constructor(
    private readonly pairs: readonly RubyPair[],
    /** What the options are of, such as `Column users.email`. */
    readonly owner: string,
    readonly line: number,
    private readonly builder: SqlSchemaBuilder,
  ) {}

  has(key: string): boolean {
    return this.pairs.some((pair) => pair.key === key);
  }

  /** The value as written, `nil` included. */
  valueOf(key: string): RubyValue | undefined {
    this.askedFor.add(key);
    return valueIn(this.pairs, key);
  }

  /** Reads a value with `read`; null for none, for `nil` and, with a line in the log, for others. */
  private read<Read>(key: string, read: (value: RubyValue) => Read | null): Read | null {
    const value = this.valueOf(key);
    if (value === undefined || value.kind === "nil") {
      return null;
    }
    const found = read(value);
    if (found === null) {
      this.warnNotUnderstood(key);
    }
    return found;
  }

  /** A whole number from 0. */
  numberOf(key: string): number | null {
    return this.read(key, (value) => {
      const digits = value.kind === "number" ? value.value.replaceAll("_", "") : "";
      return /^\d+$/.test(digits) ? Number(digits) : null;
    });
  }

  booleanOf(key: string): boolean | null {
    return this.read(key, (value) => (value.kind === "boolean" ? value.value : null));
  }

  nameOf(key: string): string | null {
    return this.read(key, nameOf);
  }

  namesOf(key: string): string[] | null {
    return this.read(key, namesOf);
  }

  /** An option that is off, on, or on with options of its own (`index: { unique: true }`). */
  switchOf(key: string): readonly RubyPair[] | null {
    const read = this.read(key, (value) => {
      if (value.kind === "pairs") {
        return { pairs: value.pairs };
      }
      return value.kind === "boolean" ? { pairs: value.value ? [] : null } : null;
    });
    return read?.pairs ?? null;
  }

  warn(message: string): void {
    this.builder.warn(this.line, `${this.owner}: ${message}`);
  }

  /** Lists the options a diagram has no place for and that change what the owner does. */
  warnAboutNotKept(keys: readonly string[]): void {
    for (const key of keys) {
      const value = this.valueOf(key);
      if (value && value.kind !== "nil" && !(value.kind === "boolean" && !value.value)) {
        this.warn(`${key} is not kept`);
      }
    }
  }

  warnNotUnderstood(key: string): void {
    this.warn(`the option ${key} was not understood and is left out`);
  }

  /** Lists the options nobody asked for; `withoutPlace` are Rails' own that a diagram has no place for. */
  warnAboutRest(withoutPlace: readonly string[]): void {
    for (const key of new Set(this.pairs.map((pair) => pair.key))) {
      if (!this.askedFor.has(key) && !withoutPlace.includes(key)) {
        this.warnNotUnderstood(key);
      }
    }
  }
}
