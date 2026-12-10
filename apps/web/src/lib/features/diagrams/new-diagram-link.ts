/**
 * File > New in the editor (NV-05.1, D4 of the menu bar plan) goes to the diagram list with
 * `?new`, which opens the New diagram dialog there: the list is the one place new diagrams are
 * made and saved (DB-01.1, PG-11.4).
 */
export const newDiagramSearchParameter = "new";

/** The diagram list's address that opens the New diagram dialog, from the list's own path. */
export function newDiagramAddress(diagramListPath: string): string {
  return `${diagramListPath}?${newDiagramSearchParameter}`;
}

/** Whether the address asks for the New diagram dialog, with or without a value. */
export function asksForNewDiagram(url: { searchParams: Pick<URLSearchParams, "has"> }): boolean {
  return url.searchParams.has(newDiagramSearchParameter);
}
