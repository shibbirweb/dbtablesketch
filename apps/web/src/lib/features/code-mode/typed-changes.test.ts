import { ChangeSet } from "@codemirror/state";
import type { TextChange } from "@dbtablesketch/core-protocol";
import { describe, expect, test } from "vitest";

import { applyChanges } from "./simulated-code-core.ts";
import { TypedChanges } from "./typed-changes.ts";

/** The editor's text, changed as CodeMirror changes it. */
class Editor {
  typed: TypedChanges;
  text: string;

  constructor(text: string) {
    this.text = text;
    this.typed = new TypedChanges(text, 1);
  }

  type(from: number, to: number, insert: string): void {
    const changes = ChangeSet.of({ from, to, insert }, this.text.length, "\n");
    this.text = applyChanges(this.text, [{ from, to, insert }]);
    this.typed.type(changes);
  }

  take(changes: ReturnType<TypedChanges["takeEdits"]>): void {
    if (changes instanceof ChangeSet) {
      const list: TextChange[] = [];
      changes.iterChanges((from, to, _fromAfter, _toAfter, inserted) => {
        list.push({ from, to, insert: inserted.toString() });
      });
      this.text = applyChanges(this.text, list);
    }
  }
}

/** Numbers that look random and are the same in every run. */
function numbersFrom(seed: number): (limit: number) => number {
  let state = seed;
  return (limit) => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return Math.floor((state / 2_147_483_648) * limit);
  };
}

describe("typed changes", () => {
  test("CM-03.5 a burst of typing is one edit of the core's text", () => {
    const editor = new Editor("Table a {\n}\n");
    editor.type(9, 9, "\n  id int");
    editor.type(18, 18, " [pk]");
    expect(editor.typed.send()).toEqual({
      changes: [{ from: 9, to: 9, insert: "\n  id int [pk]" }],
      editor_revision: 1,
    });
    // One at a time.
    editor.type(0, 0, "// a\n");
    expect(editor.typed.send()).toBeNull();
    editor.typed.settle();
    expect(editor.typed.send()?.editor_revision).toBe(2);
  });

  test("what is typed and taken away again is not sent, since the core counts no revision for it", () => {
    const editor = new Editor("Table a {\n}\n");
    editor.type(0, 0, "x");
    editor.type(0, 1, "");
    expect(editor.typed.send()).toBeNull();
    expect(editor.typed.isAhead).toBe(false);
  });

  test("CM-04.6 what was typed is moved behind an edit of the canvas, and neither is lost", () => {
    const editor = new Editor("Table a {\n  id int\n}\n");
    editor.type(18, 18, "\n  name text");
    editor.take(editor.typed.takeEdits([{ from: 6, to: 7, insert: "accounts" }], 2));
    expect(editor.text).toBe("Table accounts {\n  id int\n  name text\n}\n");
    expect(editor.typed.send()).toEqual({
      changes: [{ from: 25, to: 25, insert: "\n  name text" }],
      editor_revision: 2,
    });
  });

  test("an edit that was taken before the canvas changed the text is not moved again", () => {
    const editor = new Editor("ab");
    editor.type(1, 1, "X");
    editor.typed.send();
    // Revision 2 is the edit on its way, whose answer comes later.
    editor.take(editor.typed.takeEdits([{ from: 0, to: 1, insert: "" }], 3));
    expect(editor.text).toBe("Xb");
    editor.typed.settle();
    expect(editor.typed.revision).toBe(3);
    expect(editor.typed.text().toString()).toBe("Xb");
  });

  test("an edit that was missed is told, and one that is known changes nothing", () => {
    const editor = new Editor("ab");
    expect(editor.typed.takeEdits([], 5)).toBe("missed");
    expect(editor.typed.takeEdits([], 1)).toBeNull();
    editor.type(2, 2, "c");
    editor.take(editor.typed.takeText("Ab", 5));
    expect(editor.text).toBe("Abc");
  });

  test("Windows line ends and emoji keep the core's positions", () => {
    const editor = new Editor("// 🛒\r\nTable a {\r\n}\r\n");
    editor.type(17, 17, " // é");
    expect(editor.typed.send()?.changes).toEqual([{ from: 17, to: 17, insert: " // é" }]);
    editor.typed.settle();
    expect(editor.typed.text().toString()).toBe(editor.text);
  });

  test("CM-04.6 both texts are the same after any order of typing, answers and canvas edits", () => {
    for (let seed = 1; seed <= 300; seed++) {
      const numberBelow = numbersFrom(seed);
      const editor = new Editor("Table a {\n  id int\n}\n");
      let coreText = editor.text;
      let coreRevision = 1;
      /** What the core said and the editor has not heard yet, in order. */
      const messages: (() => void)[] = [];
      /** What the editor sent and the core has not read yet. */
      const requests: (() => void)[] = [];
      const send = () => {
        const edit = editor.typed.send();
        if (!edit) {
          return;
        }
        requests.push(() => {
          if (edit.editor_revision !== coreRevision) {
            messages.push(() => editor.typed.takeBack());
            return;
          }
          coreText = applyChanges(coreText, edit.changes);
          coreRevision += 1;
          messages.push(() => editor.typed.settle());
        });
      };
      const steps = [
        () => {
          const from = numberBelow(editor.text.length + 1);
          const to = Math.min(editor.text.length, from + numberBelow(3));
          editor.type(from, to, "xy\n".slice(0, numberBelow(4)));
        },
        () => {
          const from = numberBelow(coreText.length + 1);
          const to = Math.min(coreText.length, from + numberBelow(4));
          const changes = [{ from, to, insert: "CDE".slice(0, 1 + numberBelow(3)) }];
          coreText = applyChanges(coreText, changes);
          coreRevision += 1;
          const revision = coreRevision;
          messages.push(() => editor.take(editor.typed.takeEdits(changes, revision)));
        },
        send,
        () => requests.shift()?.(),
        () => messages.shift()?.(),
        () => messages.shift()?.(),
      ];
      for (let step = 0; step < 60; step++) {
        steps[numberBelow(steps.length)]!();
        expect(editor.typed.text().toString()).toBe(editor.text);
      }
      for (let round = 0; round < 200 && (editor.typed.isAhead || messages.length > 0); round++) {
        send();
        requests.shift()?.();
        messages.shift()?.();
      }
      expect(editor.text, `seed ${seed}`).toBe(coreText);
      expect(editor.typed.isAhead).toBe(false);
    }
  });
});
