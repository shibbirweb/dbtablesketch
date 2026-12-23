// The order that creates each table after the ones its foreign keys name (EX-03.1), and the foreign
// keys no order can keep (cycles), which are added once every table exists. The Rust core's
// `table_order.rs` gives the same order.
import type { Diagram, Relationship, Table } from "@dbtablesketch/core-protocol";

export type TableOrder = {
  tables: Table[];
  /** The foreign keys whose table comes before the one they name, in the document's order. */
  lateForeignKeys: Relationship[];
};

/** The places of the tables that wait for no other table; gives the smallest first. */
class FreePlaces {
  /** A binary heap: no place is larger than the two below it. */
  private readonly heap: number[] = [];

  add(place: number): void {
    let position = this.heap.length;
    this.heap.push(place);
    while (position > 0) {
      const parent = (position - 1) >> 1;
      if (this.heap[parent]! <= place) {
        break;
      }
      this.heap[position] = this.heap[parent]!;
      position = parent;
    }
    this.heap[position] = place;
  }

  takeFirst(): number | undefined {
    const first = this.heap[0];
    const last = this.heap.pop();
    if (last === undefined || this.heap.length === 0) {
      return first;
    }
    let position = 0;
    for (;;) {
      let child = position * 2 + 1;
      if (child + 1 < this.heap.length && this.heap[child + 1]! < this.heap[child]!) {
        child += 1;
      }
      if (child >= this.heap.length || this.heap[child]! >= last) {
        break;
      }
      this.heap[position] = this.heap[child]!;
      position = child;
    }
    this.heap[position] = last;
    return first;
  }
}

/**
 * The tables in the order of their foreign keys. Among the free tables the first in the document
 * goes first; when none is free (a cycle), the first remaining one goes and its foreign keys to
 * the tables still remaining are late. A foreign key to its own table is never late, and a
 * many-to-many relationship is no foreign key.
 */
export function tablesByDependency(document: Diagram): TableOrder {
  const { tables, relationships } = document.schema;
  const placeOfTable = new Map(tables.map((table, place) => [table.id, place]));
  /** For each table, how many of its foreign keys name a table that has not gone yet. */
  const waitingKeys = tables.map(() => 0);
  /** For each table, the tables with a foreign key to it, once per key. */
  const referencingPlaces: number[][] = tables.map(() => []);
  const foreignKeys: { relationship: Relationship; from: number; to: number }[] = [];
  for (const relationship of relationships) {
    const from = placeOfTable.get(relationship.from.table_id);
    const to = placeOfTable.get(relationship.to.table_id);
    if (
      from === undefined ||
      to === undefined ||
      from === to ||
      relationship.kind === "many_to_many"
    ) {
      continue;
    }
    foreignKeys.push({ relationship, from, to });
    waitingKeys[from]! += 1;
    referencingPlaces[to]!.push(from);
  }

  const freePlaces = new FreePlaces();
  waitingKeys.forEach((count, place) => {
    if (count === 0) {
      freePlaces.add(place);
    }
  });
  /** Where each table went in the order; null while it remains. */
  const positions: (number | null)[] = tables.map(() => null);
  const ordered: Table[] = [];
  let firstRemaining = 0;
  while (ordered.length < tables.length) {
    let place = freePlaces.takeFirst();
    if (place === undefined) {
      while (positions[firstRemaining] !== null) {
        firstRemaining += 1;
      }
      place = firstRemaining;
    }
    positions[place] = ordered.length;
    ordered.push(tables[place]!);
    for (const referencing of referencingPlaces[place]!) {
      waitingKeys[referencing]! -= 1;
      if (waitingKeys[referencing] === 0 && positions[referencing] === null) {
        freePlaces.add(referencing);
      }
    }
  }
  return {
    tables: ordered,
    lateForeignKeys: foreignKeys
      .filter(({ from, to }) => positions[from]! < positions[to]!)
      .map(({ relationship }) => relationship),
  };
}
