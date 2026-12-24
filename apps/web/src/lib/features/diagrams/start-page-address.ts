// The start page's address once what it asked for is taken off, so a reload or Back never does the
// same again.

/** The address without its hash and without the named search parameters. */
export function addressWithout(address: string, searchParameters: string[]): URL {
  const remaining = new URL(address.replace(/#.*$/, ""));
  for (const searchParameter of searchParameters) {
    remaining.searchParams.delete(searchParameter);
  }
  return remaining;
}
