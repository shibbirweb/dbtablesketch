// Copying a text, such as a link, and saying so.
import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

export type CopyWords = {
  copied: string;
  notCopied: string;
  /** What the person can do instead. */
  copyByHand: string;
};

/** Copies the text and says so. False when the browser refuses, as on a server without HTTPS. */
export async function copyText(text: string, words: CopyWords): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    toast.error(words.notCopied, { description: words.copyByHand });
    return false;
  }
  toast.success(words.copied);
  return true;
}
