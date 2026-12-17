<script lang="ts">
  // Help > About DBTableSketch (PG-10.3): the version, the channel, the license and links to the
  // source code and the docs. Shared by the preview and the real editor. The static build links its
  // own source; server mode the shared link, which follows the server's (SV-09.2, SV-09.3).
  import * as Dialog from "@dbtablesketch/ui/components/ui/dialog/index.js";

  import { appChannel, appVersion, docsUrl, isServerMode, sourceCodeUrl } from "#lib/app-info.ts";
  import { sourceLink } from "#lib/features/source-code/source-link.svelte.ts";
  import { messages } from "#lib/i18n/en.ts";

  let { isOpen, onOpenChange }: { isOpen: boolean; onOpenChange: (isOpen: boolean) => void } =
    $props();

  const labels = messages.aboutDialog;
</script>

<Dialog.Root open={isOpen} {onOpenChange}>
  <Dialog.Content class="sm:max-w-md">
    <Dialog.Header>
      <Dialog.Title>{labels.title}</Dialog.Title>
      <Dialog.Description class="text-sm text-muted-foreground"
        >{labels.description}</Dialog.Description
      >
    </Dialog.Header>
    <dl class="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm" data-testid="about-details">
      <dt class="text-muted-foreground">{labels.version}</dt>
      <dd data-testid="about-version">{appVersion}</dd>
      <dt class="text-muted-foreground">{labels.channel}</dt>
      <dd data-testid="about-channel">{appChannel}</dd>
      <dt class="text-muted-foreground">{labels.license}</dt>
      <dd>{labels.licenseName}</dd>
    </dl>
    <!-- eslint-disable svelte/no-navigation-without-resolve -- external addresses -->
    <div class="flex flex-wrap gap-4 text-sm">
      <a
        class="underline underline-offset-4 hover:text-foreground"
        href={isServerMode ? sourceLink.url : sourceCodeUrl}
        target="_blank"
        rel="noopener noreferrer">{labels.sourceCode}</a
      >
      <a
        class="underline underline-offset-4 hover:text-foreground"
        href={docsUrl}
        target="_blank"
        rel="noopener noreferrer">{labels.docs}</a
      >
    </div>
    <!-- eslint-enable svelte/no-navigation-without-resolve -->
  </Dialog.Content>
</Dialog.Root>
