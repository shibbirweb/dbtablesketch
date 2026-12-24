// What the editor says when a change is over the playground's table cap (PG-02.2), with Save to
// account, which has no cap.
import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { editorMessages } from "#lib/i18n/editor-messages.ts";
import type { TableCapError } from "#lib/state/table-cap.ts";

export function showTableCapMessage({ message, saveToAccount }: TableCapError): void {
  toast.error(
    message,
    saveToAccount && {
      action: { label: editorMessages.saveToAccount.save, onClick: saveToAccount },
    },
  );
}
