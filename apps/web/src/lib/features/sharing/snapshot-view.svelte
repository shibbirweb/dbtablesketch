<script lang="ts">
  // A snapshot's page (PG-07.5): the shared view's read-only canvas (SH-01.5) on a copy that never
  // changes, with the date it was taken and Open a copy. It is read once, since each reading counts
  // as an opening (PG-05.2), and has no History, Docs or Open in editor.
  import { Button } from "@dbtablesketch/ui/components/ui/button/index.js";
  import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

  import ReadOnlyCanvas from "#lib/features/shell/read-only-canvas.svelte";
  import { describeTaggedTime } from "#lib/features/version-history/version-time.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { sharingMessages } from "#lib/i18n/sharing-messages.ts";
  import type { SharedDiagramAnswer } from "#lib/server-api/sharing-client.ts";
  import type { SnapshotAnswer } from "#lib/server-api/snapshot-client.ts";
  import { TableCapError } from "#lib/state/table-cap.ts";

  import SharedDiagramPage from "./shared-diagram-page.svelte";
  import { SharedDiagramSession } from "./shared-diagram-session.svelte.ts";
  import SharedMessagePage from "./shared-message-page.svelte";
  import SharedTablePanel from "./shared-table-panel.svelte";

  type Props = {
    readSnapshot: () => Promise<SnapshotAnswer>;
    /** Opens the document as a new diagram of the visitor's own. */
    openCopy: (document: ArrayBuffer) => Promise<void>;
  };

  let { readSnapshot, openCopy }: Props = $props();

  const labels = sharingMessages.snapshot;

  let snapshot = $state.raw<Extract<SnapshotAnswer, { kind: "snapshot" }> | null>(null);
  /** Why there is no diagram, for good. */
  let missing = $state<"expired" | "not_found" | null>(null);
  let isOpeningCopy = $state(false);

  const opened = new SharedDiagramSession(readOnce);
  const { session } = opened;

  /** The shown snapshot has an entity tag, so every later check is answered here, without a request. */
  async function readOnce(entityTag: string | null): Promise<SharedDiagramAnswer> {
    if (entityTag !== null) {
      return { kind: "unchanged" };
    }
    // One that was read and could not be drawn is not read again.
    const answer = snapshot ?? (await readSnapshot());
    if (answer.kind !== "snapshot") {
      missing = answer.kind;
      return { kind: "not_shared" };
    }
    snapshot = answer;
    const { diagramId, bytes } = answer;
    // Copied, so the bytes for Open a copy stay whole.
    return { kind: "diagram", entityTag: "snapshot", diagramId, bytes: bytes.slice(0) };
  }

  async function openACopy() {
    if (snapshot === null || isOpeningCopy) {
      return;
    }
    isOpeningCopy = true;
    try {
      await openCopy(snapshot.bytes);
    } catch (error) {
      const { message } = error as Error;
      if (error instanceof TableCapError) {
        toast.error(message);
      } else {
        toast.error(labels.copyNotOpened, { description: message });
      }
    } finally {
      isOpeningCopy = false;
    }
  }
</script>

<svelte:head>
  <!-- With a diagram the title is SharedDiagramPage's. -->
  {#if missing !== null}
    <title>{labels.missingPageTitle} | {messages.appName}</title>
  {/if}
</svelte:head>

{#if missing === "expired"}
  <SharedMessagePage title={labels.expired} />
{:else if missing === "not_found"}
  <SharedMessagePage title={labels.notFound} text={labels.notFoundText} />
{:else}
  <SharedDiagramPage {opened}>
    <div class="flex h-dvh flex-col overflow-hidden">
      <header
        data-editor-region="shared-diagram-bar"
        aria-label={labels.bar}
        class="flex min-h-11 shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b bg-card px-3 py-1.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <h1 class="min-w-0 text-sm font-medium wrap-anywhere" data-testid="shared-diagram-name">
          {session.diagramName}
        </h1>
        <p class="mr-auto text-sm text-muted-foreground">
          {sharingMessages.viewOnly}{#if snapshot !== null}, {labels.taken}
            <time datetime={snapshot.createdAt}>{describeTaggedTime(snapshot.createdAt)}</time>{/if}
        </p>
        {#if session.isReadOnly}
          <p class="text-sm text-muted-foreground">{sharingMessages.savedByNewerApp}</p>
        {/if}
        <Button
          variant="outline"
          size="sm"
          aria-busy={isOpeningCopy}
          onclick={() => void openACopy()}
        >
          {labels.openCopy}
        </Button>
      </header>
      <main class="flex min-h-0 min-w-0 flex-1 max-sm:flex-col">
        <ReadOnlyCanvas bind:this={opened.canvas} {session}>
          {#snippet beside()}<SharedTablePanel {session} />{/snippet}
        </ReadOnlyCanvas>
      </main>
    </div>
  </SharedDiagramPage>
{/if}
