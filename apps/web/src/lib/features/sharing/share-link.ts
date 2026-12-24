// The addresses of a public diagram, and copying them or what holds them.
import { resolve } from "$app/paths";

import { shareMessages } from "#lib/i18n/share-messages.ts";

import { copyText } from "./copy-text.ts";

/** The link of the shared view (SH-02.3): `<app url>/s/<share id>`. */
export function shareLinkOf(shareId: string): string {
  return new URL(resolve("/s/[shareId]", { shareId }), location.origin).href;
}

/** What another page can frame of a public diagram (SH-03.1, DC-06.3). */
export type EmbedContent = "canvas" | "docs";

/** The address another page frames (SH-03.1): `<app url>/embed/<share id>`, with `/docs` for the docs. */
export function embedAddressOf(shareId: string, content: EmbedContent): string {
  const address =
    content === "docs"
      ? resolve("/embed/[shareId]/docs/[...tablePath]", { shareId, tablePath: "" })
      : resolve("/embed/[shareId]", { shareId });
  return new URL(address, location.origin).href;
}

/** The address of the diagram's image (SH-04.3): `<app url>/api/shared/<share id>/image.png`. */
export function shareImageAddressOf(shareId: string): string {
  const appAddress = new URL(resolve("/"), location.origin);
  return new URL(`api/shared/${encodeURIComponent(shareId)}/image.png`, appAddress).href;
}

/** The page of a playground snapshot (PG-07.3): `<app url>/snapshot/<snapshot id>`. */
export function snapshotPageLinkOf(snapshotId: string): string {
  return new URL(resolve("/snapshot/[snapshotId]", { snapshotId }), location.origin).href;
}

export function copyShareLink(shareLink: string): Promise<boolean> {
  return copyText(shareLink, {
    copied: shareMessages.linkCopied,
    notCopied: shareMessages.linkNotCopied,
    copyByHand: shareMessages.copyByHand,
  });
}

export function copySnapshotLink(snapshotLink: string): Promise<boolean> {
  return copyText(snapshotLink, shareMessages.snapshot);
}

export function copyEmbedSnippet(snippet: string): Promise<boolean> {
  return copyText(snippet, shareMessages.embed);
}

export function copyMarkdown(markdown: string): Promise<boolean> {
  return copyText(markdown, shareMessages.markdown);
}
