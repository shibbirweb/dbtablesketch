<script lang="ts">
  // The Updates section of /settings/instance (SV-08): the running version and channel, Check for
  // updates in `manual` and `daily` mode, and the last result. It renders its props; the page owns
  // the state and the requests. Release notes are Markdown shown as text, never as HTML (SV-08.6).
  import LoaderCircleIcon from "@lucide/svelte/icons/loader-circle";

  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";

  import {
    describeCheckTime,
    describeReleaseDate,
    upgradeCommand,
  } from "#lib/features/settings/update-check-text.ts";
  import { messages } from "#lib/i18n/en.ts";
  import type { UpdateCheckStatus } from "#lib/server-api/update-check-client.ts";

  type Props = {
    status: UpdateCheckStatus;
    isChecking: boolean;
    /** Why Check for updates itself failed (not a failed check, which is a result). */
    checkProblem: string | null;
    onCheck: () => void;
  };

  let { status, isChecking, checkProblem, onCheck }: Props = $props();

  const labels = messages.settingsPages;
  // In `off` mode the section shows only the version and channel (SV-08.2).
  const result = $derived(status.mode === "off" ? null : status.result);
  const isDevelopmentBuild = $derived(
    status.channel === "dev" || result?.kind === "developmentBuild",
  );
  const isCheckShown = $derived(status.mode !== "off" && !isDevelopmentBuild);
  const command = $derived(upgradeCommand(status.channel, status.installMethod));
</script>

<div class="grid gap-3" data-testid="updates-content">
  <p class="text-sm">{labels.runningVersion(status.runningVersion, status.channel)}</p>

  {#if status.mode === "off"}
    <!-- Nothing more: the server never asks while the mode is off. -->
  {:else if isDevelopmentBuild}
    <p class="text-sm text-muted-foreground">{labels.releaseBuildsOnly}</p>
  {:else if result?.kind === "latest"}
    <div class="grid gap-0.5">
      <p class="text-sm font-medium">{labels.latestVersion}</p>
      <p class="text-xs text-muted-foreground">
        {labels.checkedAt(describeCheckTime(result.checkedAt))}
      </p>
    </div>
  {:else if result?.kind === "failed"}
    <div class="grid gap-0.5">
      <p class="text-sm font-medium text-destructive">{labels.couldNotCheck}</p>
      <p class="text-xs text-muted-foreground">
        {labels.triedAt(describeCheckTime(result.checkedAt))}
      </p>
    </div>
  {:else if result?.kind === "newerRelease"}
    <div class="grid gap-3" data-testid="update-offer">
      <div class="grid gap-0.5">
        <p class="text-sm font-medium">{labels.newerVersionAvailable(result.version)}</p>
        <p class="text-xs text-muted-foreground">
          {labels.publishedOn(describeReleaseDate(result.publishedAt))}
        </p>
        <p class="text-xs text-muted-foreground">
          {labels.checkedAt(describeCheckTime(result.checkedAt))}
        </p>
      </div>
      {#if result.notes.trim() !== ""}
        <div class="grid gap-1">
          <p class="text-xs font-medium text-muted-foreground">{labels.releaseNotesLabel}</p>
          <pre
            class="rounded-md border bg-muted/40 p-3 font-sans text-xs break-words whitespace-pre-wrap"
            data-testid="release-notes">{result.notes}</pre>
        </div>
      {/if}
      <!-- eslint-disable svelte/no-navigation-without-resolve -- the release's page on GitHub -->
      {#if result.url !== ""}
        <p class="text-sm">
          <a
            class="text-blueprint underline underline-offset-4"
            href={result.url}
            target="_blank"
            rel="noreferrer">{labels.releaseNotesLink}</a
          >
        </p>
      {/if}
      {#if command !== null}
        <div class="grid gap-1">
          <p class="text-xs font-medium text-muted-foreground">{labels.upgradeWith}</p>
          <code class="rounded-md border bg-muted/40 px-3 py-2 font-mono text-xs break-all"
            >{command}</code
          >
        </div>
      {:else if result.url !== ""}
        <p class="text-sm">
          <a
            class="text-blueprint underline underline-offset-4"
            href={result.url}
            target="_blank"
            rel="noreferrer">{labels.downloadNewRelease}</a
          >
        </p>
      {/if}
      <!-- eslint-enable svelte/no-navigation-without-resolve -->
    </div>
  {/if}

  {#if isCheckShown}
    <div class="grid gap-2">
      <div>
        <Button variant="outline" onclick={onCheck} disabled={isChecking} aria-busy={isChecking}>
          {#if isChecking}
            <LoaderCircleIcon aria-hidden="true" class="animate-spin" />{labels.checkingForUpdates}
          {:else}
            {labels.checkForUpdates}
          {/if}
        </Button>
      </div>
      {#if checkProblem}
        <p class="text-sm text-destructive" role="alert">{checkProblem}</p>
      {/if}
    </div>
  {/if}
</div>
