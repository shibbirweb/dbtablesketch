// Records how to take back every change an operation makes to the document, so a batch can be
// rolled back when one of its operations fails (a batch is atomic) and undone later as one step
// (09-core-interface.md, Editing and History). Operations change the document only through it.

export type UndoStep = () => void;

export class ChangeRecorder {
  private readonly undoSteps: UndoStep[] = [];

  /** Sets a field (or a map entry), remembering the old value or that there was none. */
  setField<Target extends object, Key extends keyof Target>(
    target: Target,
    key: Key,
    value: Target[Key],
  ): void {
    const hadKey = Object.hasOwn(target, key);
    const previous = target[key];
    target[key] = value;
    this.undoSteps.push(() => {
      if (hadKey) {
        target[key] = previous;
      } else {
        delete target[key];
      }
    });
  }

  /** Removes a map entry, remembering its value. */
  deleteEntry<Value>(map: Record<string, Value>, key: string): void {
    if (!Object.hasOwn(map, key)) {
      return;
    }
    const previous = map[key]!;
    delete map[key];
    this.undoSteps.push(() => {
      map[key] = previous;
    });
  }

  insertAt<Item>(list: Item[], position: number, item: Item): void {
    list.splice(position, 0, item);
    this.undoSteps.push(() => {
      list.splice(position, 1);
    });
  }

  removeAt<Item>(list: Item[], position: number): Item {
    const [removed] = list.splice(position, 1) as [Item];
    this.undoSteps.push(() => {
      list.splice(position, 0, removed);
    });
    return removed;
  }

  /** Takes back everything recorded so far, newest first. */
  rollBack(): void {
    undoAll(this.undoSteps);
    this.undoSteps.length = 0;
  }

  /** The recorded steps, oldest first, for the history entry. */
  steps(): UndoStep[] {
    return [...this.undoSteps];
  }
}

/** Runs undo steps newest first. */
export function undoAll(undoSteps: readonly UndoStep[]): void {
  for (let position = undoSteps.length - 1; position >= 0; position--) {
    undoSteps[position]!();
  }
}
