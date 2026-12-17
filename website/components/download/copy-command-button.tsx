"use client";

import { CheckIcon, CopyIcon } from "lucide-react";
import { useState } from "react";

/**
 * Puts exactly `text` on the clipboard and says Copied for a moment: the Docker command (WS-07.3)
 * or the Install with AI prompt (WS-05.2).
 */
export function CopyCommandButton({ text, label }: { text: string; label: string }) {
  const [isCopied, setIsCopied] = useState(false);

  async function copyCommand() {
    await navigator.clipboard.writeText(text);
    setIsCopied(true);
    window.setTimeout(() => setIsCopied(false), 2000);
  }

  return (
    <button
      type="button"
      aria-label={label}
      onClick={copyCommand}
      className="inline-flex shrink-0 items-center gap-1.5 rounded-md border bg-fd-card px-2.5 py-1 text-xs font-medium text-fd-foreground shadow-sm transition-colors hover:bg-fd-accent"
    >
      {isCopied ? (
        <CheckIcon aria-hidden="true" className="size-3.5" />
      ) : (
        <CopyIcon aria-hidden="true" className="size-3.5" />
      )}
      <span aria-live="polite">{isCopied ? "Copied" : "Copy"}</span>
    </button>
  );
}
