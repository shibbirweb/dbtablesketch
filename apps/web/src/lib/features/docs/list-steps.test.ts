// Which rows of a long list are drawn with the page, and which steps are drawn again after a save.
import { expect, test } from "vitest";

import { listSteps, rowsAtOnce, rowsPerStep } from "./list-steps.ts";

const rowCount = rowsAtOnce + 2 * rowsPerStep + 10;
const rows = Array.from({ length: rowCount }, (_, position) => ({ id: `${position}` }));

test("DC-01.6 only the first rows of a page are drawn at once", () => {
  const steps = listSteps(rows, 0, []);
  expect(steps.map((step) => step.rows.length)).toEqual([rowsAtOnce, rowsPerStep, rowsPerStep, 10]);
  expect(steps.flatMap((step) => step.rows)).toEqual(rows);
  expect(steps.map(({ isDrawnAtOnce }) => isDrawnAtOnce)).toEqual([true, false, false, false]);
  expect(listSteps(rows, rowsAtOnce, [])[0]!.isDrawnAtOnce).toBe(false);
  expect(listSteps(rows.slice(0, 3), 0, []).map((step) => step.rows.length)).toEqual([3]);
  expect(listSteps([], 0, [])).toEqual([]);
});

test("DC-01.4 a changed row makes its own step another object and keeps the others", () => {
  const steps = listSteps(rows, 0, []);
  const changedRows = [...rows];
  changedRows[rowsAtOnce + 1] = { id: "changed" };
  const newSteps = listSteps(changedRows, 0, steps);
  const keptSteps = newSteps.map((step, position) => step === steps[position]);
  expect(keptSteps).toEqual([true, false, true, true]);
  expect(newSteps.flatMap((step) => step.rows)).toEqual(changedRows);
});

test("DC-01.4 added and removed rows change the steps from there on", () => {
  const steps = listSteps(rows, 0, []);
  const fewerSteps = listSteps(rows.slice(0, rowsAtOnce + 1), 0, steps);
  expect(fewerSteps.map((step, position) => step === steps[position])).toEqual([true, false]);
  const moreSteps = listSteps([...rows, { id: "last" }], 0, steps);
  const keptSteps = moreSteps.map((step, position) => step === steps[position]);
  expect(keptSteps).toEqual([true, true, true, false]);
});
