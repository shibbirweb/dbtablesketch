<script lang="ts">
  // Where a file fetched from GitHub came from, on Options and Review: the repository, the branch
  // and the path (IM-16.4), the last two unsplit when the address does not say where the branch ends. Nothing for any other source.
  import { editorMessages } from "#lib/i18n/editor-messages.ts";

  import type { ImportFlow } from "./import-flow.svelte.ts";

  type Props = { flow: ImportFlow };

  let { flow }: Props = $props();
  const labels = editorMessages.importDialog.github;
</script>

{#if flow.githubLocation !== null}
  {@const { owner, repository, branch, path, isBranchUncertain } = flow.githubLocation}
  <p class="shrink-0 text-sm font-medium wrap-anywhere" data-import-github-location>
    {isBranchUncertain
      ? labels.fetchedFromBranchAndPath(`${owner}/${repository}`, `${branch}/${path}`)
      : labels.fetchedFrom(`${owner}/${repository}`, branch, path)}
  </p>
{/if}
