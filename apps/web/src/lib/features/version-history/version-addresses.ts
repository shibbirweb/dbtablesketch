// The addresses of version history (VH-03.1, VH-04.1, VH-05.2): a version's own page, opened in a new tab,
// and the editor asked to restore a version. The callers resolve the routes.

/** The editor's parameter that names the version to restore (D5 of the version history plan). */
export const restoreSearchParameter = "restore";

/** `editorAddress`, the diagram's resolved address, asking to restore the version. */
export function restoreVersionAddress(editorAddress: string, versionId: string): string {
  return `${editorAddress}?${restoreSearchParameter}=${encodeURIComponent(versionId)}`;
}

/** Names the version to compare with the current diagram, in the editor (VH-05.2) and the shared view (VH-06.3). */
export const compareSearchParameter = "compare";

/** `diagramAddress`, the resolved address of the editor or the shared view, comparing the version. */
export function compareVersionAddress(diagramAddress: string, versionId: string): string {
  return `${diagramAddress}?${compareSearchParameter}=${encodeURIComponent(versionId)}`;
}

/** Open preview (VH-03.1): the version's page in a new tab, so the diagram stays open here. */
export function openVersionPage(versionAddress: string): void {
  window.open(versionAddress, "_blank", "noopener");
}
