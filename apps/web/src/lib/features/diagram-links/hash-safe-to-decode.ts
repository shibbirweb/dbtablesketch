/** Stands in for a badly encoded hash; it has no known key, so it is a wrong link too. */
const unreadableHash = "#unreadable-link";

/** The hash as it is, or one `readDiagramLink` calls a wrong link when it cannot be decoded. */
export function hashSafeToDecode(hash: string): string {
  try {
    // The result is used, since the build drops a call to decodeURIComponent that only may throw.
    return decodeURIComponent(hash) === "" ? "" : hash;
  } catch {
    return unreadableHash;
  }
}
