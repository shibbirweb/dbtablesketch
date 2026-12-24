// How Share > Snapshot link gets its link (PG-07): the static build writes the diagram into the link
// itself, a server's playground asks the server to keep a copy. The dialog is the same for both.

/** What came of making a link. */
export type MadeSnapshotLink =
  | { kind: "made"; link: string }
  /** Too large for a link, or for the server: the file is offered instead (PG-07.2). */
  | { kind: "too_large" }
  | { kind: "failed"; reason: string };

export type SnapshotLinkMaker = {
  /** Whether a button asks for the link first, since making it sends the diagram to a server. */
  readonly isAskedFirst: boolean;
  readonly labels: { text: string; linkHint: string; tooLarge: string };
  /** Never rejects. */
  makeLink(document: ArrayBuffer): Promise<MadeSnapshotLink>;
};
