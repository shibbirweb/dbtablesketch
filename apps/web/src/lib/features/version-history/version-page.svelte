<script lang="ts">
  // A tagged version, read-only, on a page of its own (VH-03): its document in a core session of
  // its own under the version's bar. It takes no tab lock, keeps no recovery draft and saves
  // nothing, so the diagram stays editable in the tab that has it open (VH-03.2). An older version
  // is upgraded as it is opened, in memory only (VH-04.4).
  import { onMount, type Snippet } from "svelte";

  import { appVersion } from "#lib/app-info.ts";
  import { startCoreWorker } from "#lib/core";
  import { matchesShortcut } from "#lib/commands/shortcuts.ts";
  import CodePane from "#lib/features/code-mode/code-pane.svelte";
  import { CodePaneState } from "#lib/features/code-mode/code-pane-state.svelte.ts";
  import CodeSplit from "#lib/features/code-mode/code-split.svelte";
  import { sessionCodeSource } from "#lib/features/code-mode/session-code-source.ts";
  import EditorStatePage from "#lib/features/shell/editor-state-page.svelte";
  import ReadOnlyCanvas from "#lib/features/shell/read-only-canvas.svelte";
  import { focusNextRegion } from "#lib/features/shell/region-cycle.ts";
  import { editorMessages } from "#lib/i18n/editor-messages.ts";
  import { messages } from "#lib/i18n/en.ts";
  import { CoreSession } from "#lib/state/core-session.svelte.ts";
  import { LayoutState, type EditorView } from "#lib/state/layout-state.svelte.ts";
  import type { Viewport } from "#lib/state/viewport-state.svelte.ts";
  import { storageProblemOf } from "#lib/storage/storage-adapter.ts";
  import type { LoadedVersion, VersionSummary } from "#lib/storage/version-storage.ts";
  import { useDiagramPlace } from "#lib/storage/storage-context.ts";

  import { compareVersionAddress, restoreVersionAddress } from "./version-addresses.ts";
  import VersionBar from "./version-bar.svelte";

  type Props = {
    diagramId: string;
    versionId: string;
    /** Reads the version, from the build's storage or the design preview's sample. */
    loadVersion: (diagramId: string, versionId: string) => Promise<LoadedVersion>;
  };

  let { diagramId, versionId, loadVersion }: Props = $props();
  const labels = editorMessages.versionHistory;
  const place = useDiagramPlace();
  const isOnServer = place.kind === "server";

  const session = new CoreSession(startCoreWorker());
  let version = $state.raw<VersionSummary | null>(null);
  let problem = $state.raw<{ title: string; text: string } | null>(null);

  // Canvas, Code and Split (CM-02.4): it starts with the view this browser remembers and changes
  // nothing of that, as the canvas does (VH-03.2).
  const layout = new LayoutState({ isRemembered: false });
  const codePaneState = new CodePaneState(sessionCodeSource(session));
  let shownCanvas = $state<ReadOnlyCanvas | null>(null);
  /** Where the canvas looked when it left the page for Code. */
  let startView = $state.raw<Viewport | null>(null);

  function setView(view: EditorView) {
    startView = shownCanvas?.currentView() ?? startView;
    layout.setView(view);
  }

  /** The canvas has the page's keys; in Code there is none, and only these two are left. */
  function handleKeyWithoutCanvas(event: KeyboardEvent) {
    if (layout.shownView !== "code") {
      return;
    }
    if (matchesShortcut(event, "Mod+S")) {
      event.preventDefault();
    } else if (event.key === "F6") {
      event.preventDefault();
      focusNextRegion(event.shiftKey ? -1 : 1);
    }
  }

  async function openVersion(): Promise<void> {
    // Both start at once; a version that is not there is told before the core has loaded.
    const starting = session.start(appVersion);
    starting.catch(() => undefined);
    const loaded = await loadVersion(diagramId, versionId);
    await starting;
    await session.open(loaded.bytes);
    version = loaded.summary;
  }

  onMount(() => {
    let isClosed = false;
    openVersion().catch((error: unknown) => {
      if (isClosed) {
        return;
      }
      problem =
        storageProblemOf(error) === "not_found"
          ? {
              title: isOnServer ? labels.versionNotFoundOnServerTitle : labels.versionNotFoundTitle,
              text: isOnServer ? labels.versionNotFoundOnServerText : labels.versionNotFoundText,
            }
          : { title: labels.versionNotOpenedTitle, text: (error as Error).message };
    });
    return () => {
      isClosed = true;
      session.close();
    };
  });
</script>

<svelte:window onkeydown={handleKeyWithoutCanvas} />

<svelte:head>
  <title>{version?.name ?? messages.editorTitle(diagramId)} | {messages.appName}</title>
</svelte:head>

{#if version === null}
  <EditorStatePage {problem} />
{:else}
  <div class="flex h-dvh flex-col overflow-hidden">
    <VersionBar
      {version}
      restoreAddress={restoreVersionAddress(place.diagramPath(diagramId), version.id)}
      compareAddress={compareVersionAddress(place.diagramPath(diagramId), version.id)}
      isFromNewerApp={session.isReadOnly}
      layout={{ shownView: layout.shownView, setView }}
    />
    <main class="flex min-h-0 min-w-0 flex-1">
      <CodeSplit {layout}>
        {#snippet codePane(divider: Snippet)}
          <CodePane
            {divider}
            code={codePaneState}
            documentVersion={1}
            isReadOnly
            isTypingOn={false}
            onCollapse={() => setView("canvas")}
          />
        {/snippet}
        {#snippet canvas()}
          <ReadOnlyCanvas bind:this={shownCanvas} {session} {startView} />
        {/snippet}
      </CodeSplit>
    </main>
  </div>
{/if}
