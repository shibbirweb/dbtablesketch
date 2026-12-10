// The message when the browser nears a memory or storage limit (PF-02.3, D12): one toast per
// session with two ways out, a simpler view or saving to a file.
import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { messages } from "#lib/i18n/en.ts";

export function showMemoryWarning(useSimplerView: () => void, saveToFile: () => void): void {
  toast(messages.memory.warning, {
    id: "memory-warning",
    duration: 10000,
    action: {
      label: messages.memory.saveToFile,
      onClick: saveToFile,
    },
    cancel: {
      label: messages.memory.simplerView,
      onClick: useSimplerView,
    },
  });
}
