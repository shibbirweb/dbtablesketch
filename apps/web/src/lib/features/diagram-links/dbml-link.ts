// The link that opens a DBML text as a new diagram (CM-11), read by `readDiagramLink` (PG-04.2). The
// text is behind the `#`, which a browser never sends to a server.
import type { Dialect } from "@dbtablesketch/core-protocol";

import { driverOfDialect, driverSearchParameter } from "#lib/features/diagrams/driver-link.ts";

/** A link longer than this is not made (CM-11.2, PG-07.2). */
export const longestLinkLength = 64_000;

/** `<app url>/?driver=<dialect>#dbml=<url-encoded code>`, or null when it would be too long. */
export function dbmlLinkOf(code: string, dialect: Dialect, appAddress: string): string | null {
  const address = new URL(appAddress);
  address.search = new URLSearchParams({
    [driverSearchParameter]: driverOfDialect[dialect],
  }).toString();
  // Put behind the address as text: `URL` would encode it a second way.
  address.hash = "";
  const link = `${address.href}#dbml=${encodeURIComponent(code)}`;
  return link.length > longestLinkLength ? null : link;
}
