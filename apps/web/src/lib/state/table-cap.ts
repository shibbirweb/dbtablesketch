// The most tables a playground diagram may have (PG-02): a server's admin may set it, and nothing
// else has one. A change that would add tables over it is refused before the core sees it, so the
// diagram and its undo steps stay as they are.
import type { Operation } from "@dbtablesketch/core-protocol";

import { messages } from "#lib/i18n/en.ts";

/** A diagram or a change with more tables than the cap; the message says how many are allowed. */
export class TableCapError extends Error {
  constructor(
    maximumTables: number,
    /** Moves the open diagram to an account (PG-03.1); left out where none is open. */
    readonly saveToAccount?: () => void,
  ) {
    super(messages.tableCapReached(maximumTables));
    this.name = "TableCapError";
  }
}

export class TableCap {
  readonly #maximumTables: Promise<number | null>;
  readonly #saveToAccount: (() => void) | undefined;
  /** Tables of changes sent and not answered yet, so two quick ones never pass together. */
  #tablesOnTheWay = 0;

  /** The server is asked for the cap; null, or no answer, is no cap. */
  constructor(maximumTables: Promise<number | null>, saveToAccount?: () => void) {
    this.#maximumTables = maximumTables.catch(() => null);
    this.#saveToAccount = saveToAccount;
  }

  /** Throws a TableCapError when a diagram with this many tables is over the cap. */
  async check(tableCount: number): Promise<void> {
    this.#refuseOver(await this.#maximumTables, tableCount);
  }

  /** Sends a change that adds tables, or throws a TableCapError in place of sending it. */
  async sendWithin<Result>(
    addedTables: number,
    countTables: () => number,
    send: () => Promise<Result>,
  ): Promise<Result> {
    const maximumTables = await this.#maximumTables;
    this.#refuseOver(maximumTables, countTables() + this.#tablesOnTheWay + addedTables);
    this.#tablesOnTheWay += addedTables;
    try {
      return await send();
    } finally {
      this.#tablesOnTheWay -= addedTables;
    }
  }

  #refuseOver(maximumTables: number | null, tableCount: number): void {
    if (maximumTables !== null && tableCount > maximumTables) {
      throw new TableCapError(maximumTables, this.#saveToAccount);
    }
  }
}

/**
 * How many tables the operations add. Restoring a version (`document.replace`) counts as none: the
 * browser keeps it already, as it keeps a diagram saved before there was a cap.
 */
export function countAddedTables(operations: readonly Operation[]): number {
  return operations.reduce((total, operation) => {
    if (operation.op === "table.add" || operation.op === "table.duplicate") {
      return total + 1;
    }
    if (operation.op === "objects.paste") {
      const { schema } = JSON.parse(operation.json) as { schema: { tables: unknown[] } };
      return total + schema.tables.length;
    }
    return total;
  }, 0);
}
