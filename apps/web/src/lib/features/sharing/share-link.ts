// The addresses of a public diagram, and copying them or what holds them.
import { resolve } from "$app/paths";

import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { shareMessages } from "#lib/i18n/share-messages.ts";

/** The link of the shared view (SH-02.3): `<app url>/s/<share id>`. */
export function shareLinkOf(shareId: string): string {
  return new URL(resolve("/s/[shareId]", { shareId }), location.origin).href;
}

/** The address another page frames (SH-03.1): `<app url>/embed/<share id>`. */
export function embedAddressOf(shareId: string): string {
  return new URL(resolve("/embed/[shareId]", { shareId }), location.origin).href;
}

/** Copies the text and says so. False when the browser refuses, as on a server without HTTPS. */
async function copyText(
  text: string,
  words: { copied: string; notCopied: string; copyByHand: string },
): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    toast.error(words.notCopied, { description: words.copyByHand });
    return false;
  }
  toast.success(words.copied);
  return true;
}

export function copyShareLink(shareLink: string): Promise<boolean> {
  return copyText(shareLink, {
    copied: shareMessages.linkCopied,
    notCopied: shareMessages.linkNotCopied,
    copyByHand: shareMessages.copyByHand,
  });
}

export function copyEmbedSnippet(snippet: string): Promise<boolean> {
  return copyText(snippet, shareMessages.embed);
}
