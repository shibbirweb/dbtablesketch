// Hands a written file to the browser as a download (EX-01): the real editor's export writes
// bytes from the core, so this is the design preview's `downloadTextFile` taking bytes.

/** Hands a file's bytes to the browser as a download. */
export function downloadFile(fileName: string, bytes: ArrayBuffer, mediaType: string): void {
  const fileUrl = URL.createObjectURL(new Blob([bytes], { type: mediaType }));
  const link = document.createElement("a");
  link.href = fileUrl;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  // Revoked a moment later, so the browser has started the download first.
  setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);
}
