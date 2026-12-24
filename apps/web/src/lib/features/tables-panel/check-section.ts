// What the check fields in the Tables list hold (CO-20.1, CO-20.2), shared by the editor and the
// design preview: an expression, which is never empty (the core refuses one), and an optional name.

export type EditableCheck = { id: string; name: string | null; expression: string };

/** What a field changed; the other part of the check stays as it is. */
export type CheckChange = Partial<Omit<EditableCheck, "id">>;

/** An expression on one line, as a text field shows it: an imported one may have line breaks. */
export function shownExpression(expression: string): string {
  return expression.replace(/\s*[\r\n]\s*/g, " ").trim();
}

/** The change an entered expression makes, or null to keep the check's own: empty or the same. */
export function expressionChange(check: EditableCheck, entered: string): CheckChange | null {
  const expression = entered.trim();
  return expression === "" || expression === shownExpression(check.expression)
    ? null
    : { expression };
}

/** An entered name; empty means the check has none. */
export function enteredName(entered: string): string | null {
  return entered.trim() || null;
}

/** The change an entered name makes, or null when it is the same. */
export function nameChange(check: EditableCheck, entered: string): CheckChange | null {
  const name = enteredName(entered);
  return name === enteredName(check.name ?? "") ? null : { name };
}
