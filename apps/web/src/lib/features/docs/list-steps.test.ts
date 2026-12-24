// Which steps of a long list are drawn again after a save (DC-01.4).
import { expect, test } from "vitest";

import { listSteps, rowsPerStep } from "./list-steps.ts";

const rows = Array.from({ length: 2 * rowsPerStep + 10 }, (_, position) => ({ id: `${position}` }));

test("DC-01.6 only the first rows of a page are drawn at once", () => {
  const steps = listSteps(rows, 0, []);
  expect(steps.map((step) => step.rows.length)).toEqual([rowsPerStep, rowsPerStep, 10]);
  expect(steps.map(({ isDrawnAtOnce }) => isDrawnAtOnce)).toEqual([true, false, false]);
  expect(listSteps(rows, rowsPerStep, [])[0]!.isDrawnAtOnce).toBe(false);
});

test("DC-01.4 a changed row makes its own step another object and keeps the others", () => {
  const steps = listSteps(rows, 0, []);
  const changedRows = [...rows];
  changedRows[rowsPerStep + 1] = { id: "changed" };
  const newSteps = listSteps(changedRows, 0, steps);
  expect(newSteps.map((step, position) => step === steps[position])).toEqual([true, false, true]);
  expect(newSteps.flatMap((step) => step.rows)).toEqual(changedRows);
});

test("DC-01.4 added and removed rows change the steps from there on", () => {
  const steps = listSteps(rows, 0, []);
  const fewerSteps = listSteps(rows.slice(0, rowsPerStep + 1), 0, steps);
  expect(fewerSteps.map((step, position) => step === steps[position])).toEqual([true, false]);
  const moreSteps = listSteps([...rows, { id: "last" }], 0, steps);
  expect(moreSteps.map((step, position) => step === steps[position])).toEqual([true, true, false]);
});
