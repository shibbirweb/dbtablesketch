// The steps in which a jump's tables are drawn (CM-03.6).
import { expect, test } from "vitest";

import { nextStepSize, rectangleAround, splitByArea } from "./drawing-steps.ts";

const tableAt = (id: string, x: number, y: number) => ({
  id,
  position: { x, y },
  width: 200,
  height: 100,
});
const idsOf = (tables: { id: string }[]) => tables.map(({ id }) => id);

test("CM-03.6 a step grows while frames are short and shrinks after a long one", () => {
  expect(nextStepSize(3, 16.7)).toBe(6);
  expect(nextStepSize(6, 25)).toBe(6);
  expect(nextStepSize(6, 50)).toBe(3);
});

test("CM-03.6 a step always has a table, and never more than 150", () => {
  expect(nextStepSize(1, 400)).toBe(1);
  expect(nextStepSize(100, 16.7)).toBe(150);
});

test("CM-03.6 tables in the area come first, nearest to the middle of the view first", () => {
  const view = { x: 0, y: 0, w: 1000, h: 800 };
  const { inArea, elsewhere } = splitByArea(
    [tableAt("corner", 0, 0), tableAt("away", 3000, 0), tableAt("middle", 400, 350)],
    view,
    view,
  );
  expect(idsOf(inArea)).toEqual(["middle", "corner"]);
  expect(idsOf(elsewhere)).toEqual(["away"]);
});

test("CM-03.6 a table that reaches into the area by its edge is in it", () => {
  const view = { x: 100, y: 100, w: 500, h: 500 };
  expect(idsOf(splitByArea([tableAt("edge", -50, 50)], view, view).inArea)).toEqual(["edge"]);
});

test("CM-03.6 a glide's area holds where it is, where it ends and what lies between", () => {
  expect(
    rectangleAround({ x: 0, y: 500, w: 100, h: 100 }, { x: 900, y: 0, w: 100, h: 100 }),
  ).toEqual({ x: 0, y: 0, w: 1000, h: 600 });
});
