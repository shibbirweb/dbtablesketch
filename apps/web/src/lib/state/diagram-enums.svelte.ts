// The open diagram's named enum types (`enums.get`, CO-09.5): the type picker's Enums group, the
// type text of a column using one and the values row that renames it and edits its values. Loaded
// when a document opens and again after every change to the schema, and shared through context.
import type { EnumDetail, EventPayload, Id } from "@dbtablesketch/core-protocol";
import { getContext, setContext } from "svelte";

import type { CoreSession } from "./core-session.svelte.ts";

const contextKey = Symbol("diagram-enums");

export class DiagramEnums {
  enums = $state.raw<EnumDetail[]>([]);
  /** Each enum's name by id, for the type text of the columns using it. */
  readonly names = $derived(new Map(this.enums.map((namedEnum) => [namedEnum.id, namedEnum.name])));
  readonly #session: CoreSession;
  /** The last load asked for; an older answer arriving later is dropped. */
  #loading: Promise<void> | null = null;

  constructor(session: CoreSession) {
    this.#session = session;
  }

  get(enumId: Id): EnumDetail | undefined {
    return this.enums.find((namedEnum) => namedEnum.id === enumId);
  }

  /** The enum with this name, ignoring case. */
  named(enumName: string): EnumDetail | undefined {
    const wanted = enumName.trim().toLowerCase();
    return this.enums.find((namedEnum) => namedEnum.name.toLowerCase() === wanted);
  }

  /** Asks the core for the enums again; resolves once they are here. */
  load(): Promise<void> {
    const loading: Promise<void> = this.#session
      .namedEnums()
      .then((enums) => {
        if (this.#loading === loading) {
          this.enums = enums;
        }
      })
      .catch(() => {
        // A core without `enums.get`, or no document: no named enums to offer.
        if (this.#loading === loading) {
          this.enums = [];
        }
      });
    this.#loading = loading;
    return loading;
  }

  /** Resolves once the enums asked for last have arrived. */
  async whenLoaded(): Promise<void> {
    await this.#loading;
  }

  applyChange(change: EventPayload<"changed">): void {
    if (change.schema_changed) {
      void this.load();
    }
  }

  /** Shows a new name at once, before the core's answer, so the field does not flash back. */
  showRenamed(enumId: Id, enumName: string): void {
    this.enums = this.enums.map((namedEnum) =>
      namedEnum.id === enumId ? { ...namedEnum, name: enumName } : namedEnum,
    );
  }

  clear(): void {
    this.enums = [];
  }
}

export function provideDiagramEnums(enums: DiagramEnums): DiagramEnums {
  return setContext(contextKey, enums);
}

export function useDiagramEnums(): DiagramEnums {
  return getContext<DiagramEnums>(contextKey);
}
