// What a link that holds a schema asks for (PG-04): the hash has one key, `#ddl=` (SQL), `#dbml=`,
// `#gh=` (a GitHub address) or `#patch=` (changes as JSON), with a percent-encoded text, and
// `?driver=` names the database; or `#snapshot=`, a whole diagram (PG-07.1, snapshot-link.ts). A
// browser never sends the hash to a server, so the text stays in the browser.
import type { Dialect } from "@dbtablesketch/core-protocol";

import { dialectOfDriverLink } from "#lib/features/diagrams/driver-link.ts";

const diagramLinkKinds = ["ddl", "dbml", "gh", "patch", "snapshot"] as const;

export type DiagramLinkKind = (typeof diagramLinkKinds)[number];

export type DiagramLink = {
  kind: DiagramLinkKind;
  /** The SQL, the DBML, the GitHub address, the changes as JSON or the compressed diagram. */
  text: string;
  /** The dialect `?driver=` names; null to detect it from the text (MySQL for changes). */
  dialect: Dialect | null;
  /** The `?driver=` value as typed when the app does not know it; the dialect is then null. */
  unknownDriver: string | null;
};

/** The parts of an address a link is read from. */
export type DiagramLinkAddress = {
  hash: string;
  searchParams: Pick<URLSearchParams, "get">;
};

/** The decoded text, where `+` stays a plus; null when the encoding is broken. */
function decodedText(encodedText: string): string | null {
  try {
    return decodeURIComponent(encodedText);
  } catch {
    return null;
  }
}

/**
 * Reads the address's link: null when it has no hash, and "wrong_link" when the hash has no known
 * key or more than one part, or its text is empty or badly encoded (PG-04.5).
 */
export function readDiagramLink(address: DiagramLinkAddress): DiagramLink | "wrong_link" | null {
  const hash = address.hash.replace(/^#/, "");
  if (hash === "") {
    return null;
  }
  const keyEnd = hash.indexOf("=");
  const kind = diagramLinkKinds.find((knownKind) => knownKind === hash.slice(0, keyEnd));
  // A `&` that belongs to the text is written `%26`, so this one starts a second part.
  if (keyEnd === -1 || kind === undefined || hash.includes("&")) {
    return "wrong_link";
  }
  const text = decodedText(hash.slice(keyEnd + 1));
  if (text === null || text.trim() === "") {
    return "wrong_link";
  }
  const driverLink = dialectOfDriverLink(address);
  return {
    kind,
    text,
    dialect: driverLink?.isKnown ? driverLink.dialect : null,
    unknownDriver: driverLink && !driverLink.isKnown ? driverLink.driver : null,
  };
}
