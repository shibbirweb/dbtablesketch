// The address of "Show on canvas" in the docs (DC-07.3, CO-16.2): the editor's, with the table and
// maybe one of its columns, by id, so that it works after a rename too.

const tableSearchParameter = "table";
const columnSearchParameter = "column";

/** The editor's address that shows a table, or a column of it. */
export function showOnCanvasAddress(
  diagramAddress: string,
  tableId: string,
  columnId?: string,
): string {
  const parameters = new URLSearchParams({ [tableSearchParameter]: tableId });
  if (columnId !== undefined) {
    parameters.set(columnSearchParameter, columnId);
  }
  return `${diagramAddress}?${parameters}`;
}

export type ShownOnCanvas = { tableId: string; columnId: string | null };

/** What an address asks to show, and the address without it; null when it asks for nothing. */
export function takeShownOnCanvas(href: string): { shown: ShownOnCanvas; address: URL } | null {
  const address = new URL(href);
  const tableId = address.searchParams.get(tableSearchParameter);
  if (tableId === null) {
    return null;
  }
  const columnId = address.searchParams.get(columnSearchParameter);
  address.searchParams.delete(tableSearchParameter);
  address.searchParams.delete(columnSearchParameter);
  return { shown: { tableId, columnId }, address };
}
