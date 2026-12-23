// How the Ruby reader behaves on large inputs; what it reads is in the shared cases
// (ruby-calls-fixtures.test.ts).
import { describe, expect, test } from "vitest";

import { CoreFailure } from "../../core-failure";
import { readRubyCalls } from "./ruby-calls";

const tenMegabytes = 10 * 1024 * 1024;
/** Wide enough for a slow machine; a reader that goes over the text again and again takes hours. */
const widestTime = 60_000;

const repeatedToTenMegabytes = (text: string) =>
  text.repeat(Math.floor(tenMegabytes / text.length));

describe("large Ruby inputs", () => {
  test(
    "a file of columns, on lines or all on one line, is read whole",
    () => {
      const column = '    t.string "name", default: "", null: false';
      for (const lineEnd of ["\n", ";"]) {
        const columns = repeatedToTenMegabytes(column + lineEnd);
        const [table] = readRubyCalls(`create_table "a" do |t|\n${columns}end\n`);
        expect(table!.block!.calls).toHaveLength(columns.length / (column.length + 1));
      }
    },
    widestTime,
  );

  test(
    "IM-10.7 a file of open brackets is refused",
    () => {
      for (const opening of ["(", "[", "{", "f(", "do ", "[ do ", "-> {", '"#{']) {
        expect(() => readRubyCalls(`f ${repeatedToTenMegabytes(opening)}`)).toThrow(CoreFailure);
      }
    },
    widestTime,
  );
});
