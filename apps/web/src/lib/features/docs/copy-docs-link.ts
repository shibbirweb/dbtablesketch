// Copies a link into the docs (DC-04.1), from the docs and from the editor (CO-16.1).
import { copyText } from "#lib/features/sharing/copy-text.ts";
import { copyLinkMessages } from "#lib/i18n/copy-link-messages.ts";

/** Copies the whole link of an address inside the app, given resolved, and says so. */
export function copyDocsLink(address: string): Promise<boolean> {
  const link = new URL(address, location.origin).href;
  return copyText(link, {
    copied: copyLinkMessages.copied,
    notCopied: copyLinkMessages.notCopied,
    copyByHand: copyLinkMessages.copyByHand(link),
  });
}
