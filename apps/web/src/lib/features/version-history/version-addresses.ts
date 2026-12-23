// The addresses of version history (VH-03.1, VH-04.1): a version's own page, opened in a new tab,
// and the editor asked to restore a version. The callers resolve the routes.

/** The editor's parameter that names the version to restore (D5 of the version history plan). */
export const restoreSearchParameter = "restore";

/** `editorAddress`, the diagram's resolved address, asking to restore the version. */
export function restoreVersionAddress(editorAddress: string, versionId: string): string {
  return `${editorAddress}?${restoreSearchParameter}=${encodeURIComponent(versionId)}`;
}

/** Open preview (VH-03.1): the version's page in a new tab, so the diagram stays open here. */
export function openVersionPage(versionAddress: string): void {
  window.open(versionAddress, "_blank", "noopener");
}
