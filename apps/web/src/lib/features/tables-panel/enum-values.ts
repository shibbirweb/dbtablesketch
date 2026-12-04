// How an enum column's values change in its values row (CO-09.3): typed text adds values (a
// comma separates several) and skips those already there, and a value moves to a new place.

/** The values after adding the typed ones, and the first typed value that was already there. */
export function valuesWithTyped(
  values: readonly string[],
  typedText: string,
): { values: string[]; repeatedValue: string | null } {
  const typedValues = typedText
    .split(",")
    .map((value) => value.trim())
    .filter((value) => value !== "");
  const repeatedValue = typedValues.find((value) => values.includes(value)) ?? null;
  const newValues = typedValues.filter(
    (value, index) => !values.includes(value) && typedValues.indexOf(value) === index,
  );
  return { values: [...values, ...newValues], repeatedValue };
}

/** The values with one moved from `fromIndex` to `toIndex`; null when nothing moves. */
export function valuesWithMove(
  values: readonly string[],
  fromIndex: number,
  toIndex: number,
): string[] | null {
  const value = values[fromIndex];
  if (value === undefined || toIndex < 0 || toIndex >= values.length || toIndex === fromIndex) {
    return null;
  }
  const reordered = values.filter((_value, index) => index !== fromIndex);
  reordered.splice(toIndex, 0, value);
  return reordered;
}
