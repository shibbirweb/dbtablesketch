// The message when the browser nears a memory or storage limit (PF-02.3, D12): one toast per
// session with two ways out, a simpler view or saving to a file.
import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { editorMessages } from "#lib/i18n/editor-messages.ts";

export function showMemoryWarning(useSimplerView: () => void, saveToFile: () => void): void {
  toast(editorMessages.memory.warning, {
    id: "memory-warning",
    duration: 10000,
    action: {
      label: editorMessages.memory.saveToFile,
      onClick: saveToFile,
    },
    cancel: {
      label: editorMessages.memory.simplerView,
      onClick: useSimplerView,
    },
  });
}
