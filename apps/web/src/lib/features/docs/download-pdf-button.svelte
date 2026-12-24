<script lang="ts">
  // Download PDF in the docs' bar (DC-05.1): the whole diagram, as the docs on the page have it.
  import DownloadIcon from "@lucide/svelte/icons/download";
  import { onDestroy } from "svelte";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import { downloadPdfMessages } from "#lib/i18n/download-pdf-messages.ts";

  import type { DocsDescription } from "./docs-description.ts";
  import { downloadDataDictionary } from "./download-data-dictionary.ts";

  let { description }: { description: DocsDescription } = $props();

  let isWriting = $state(false);
  const leaving = new AbortController();
  onDestroy(() => leaving.abort());

  async function download() {
    if (isWriting) {
      return;
    }
    isWriting = true;
    try {
      toast(
        downloadPdfMessages.downloaded(await downloadDataDictionary(description, leaving.signal)),
      );
    } catch (error) {
      if (!leaving.signal.aborted) {
        toast.error((error as Error).message);
      }
    } finally {
      isWriting = false;
    }
  }
</script>

<!-- The button keeps its name and the focus while the file is written. -->
<Button
  variant="outline"
  size="sm"
  class="aria-disabled:cursor-default aria-disabled:opacity-50"
  title={downloadPdfMessages.download}
  aria-disabled={isWriting}
  onclick={download}
>
  <DownloadIcon aria-hidden="true" />
  <span class="sr-only md:not-sr-only">{downloadPdfMessages.download}</span>
</Button>
<p class="sr-only" role="status">{isWriting ? downloadPdfMessages.preparing : ""}</p>
