// The link of a public diagram (SH-02.3): `<app url>/s/<share id>`.
import { resolve } from "$app/paths";

import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { shareMessages } from "#lib/i18n/share-messages.ts";

export function shareLinkOf(shareId: string): string {
  return new URL(resolve("/s/[shareId]", { shareId }), location.origin).href;
}

/** Copies the link and says so. False when the browser refuses, as on a server without HTTPS. */
export async function copyShareLink(shareLink: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(shareLink);
  } catch {
    toast.error(shareMessages.linkNotCopied, { description: shareMessages.copyByHand });
    return false;
  }
  toast.success(shareMessages.linkCopied);
  return true;
}
