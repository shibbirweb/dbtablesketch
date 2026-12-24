// Loads the app's on-demand code after start (PG-10.2), so with the network gone once the app
// has loaded every Phase 1 feature still works. A reload offline needs install (PG-18).
import { preloadCode } from "$app/navigation";

import { isServerMode } from "#lib/app-info.ts";
import {
  keepWorkerScripts,
  prefetchCoreModule,
  prefetchExportModule,
  prefetchImportModule,
} from "#lib/core";
import { loadDashboardStartPage } from "#lib/features/dashboard/load-dashboard-start-page.ts";
import {
  loadDiagramLinkOpening,
  loadLinkProblemDialog,
  loadOpenedLinkLog,
} from "#lib/features/diagram-links/load-diagram-links.ts";
import {
  loadPreviewDocument,
  loadPreviewEditor,
  loadPreviewVersionPages,
} from "#lib/features/diagrams/sample-diagrams.ts";
import { loadSaveToAccount } from "#lib/features/diagrams/load-save-to-account.ts";
import {
  loadManageAccessDialog,
  loadShareControls,
  loadSnapshotDialog,
  loadSnapshotLinkMaker,
  loadSnapshotShare,
} from "#lib/features/sharing/load-share-controls.ts";
import { loadSchemaFieldEditor } from "#lib/features/inspector/load-schema-field.ts";
import { loadCheckEditor } from "#lib/features/tables-panel/load-check-editor.ts";
import { loadCompareMode } from "#lib/features/version-history/compare/load-compare-mode.ts";
import {
  loadHistoryPanel,
  loadVersionDialogs,
  loadVersionHistoryState,
} from "#lib/features/version-history/load-history-panel.ts";
import { loadBrowserVersions, loadServerVersions } from "#lib/storage/load-version-storage.ts";

export async function prefetchAppCode(): Promise<void> {
  await Promise.allSettled([
    preloadCode("/"),
    preloadCode("/d/[id]"),
    // A version's page (VH-03).
    preloadCode("/d/[id]/versions/[versionId]"),
    // A diagram's docs (DC-01).
    preloadCode("/d/[id]/docs/[...tablePath]"),
    // The tools pages (IM-12, TL-01).
    preloadCode("/tools"),
    preloadCode("/tools/sql-to-diagram"),
    preloadCode("/tools/dbml-to-diagram"),
    preloadCode("/tools/sql-formatter"),
    // Both workers' scripts and `core.wasm`, so a diagram opens with the network gone.
    keepWorkerScripts(),
    prefetchCoreModule(),
    // `import.wasm`, then `export.wasm`, unless the browser asks to save data (CR-04.5).
    prefetchImportModule().then(prefetchExportModule),
    loadPreviewEditor?.(),
    loadPreviewVersionPages?.(),
    loadPreviewDocument?.(),
    // What reads a diagram file that is opened (PG-09.1).
    import("#lib/storage/diagram-summary.ts"),
    // The right panel's History tab (NV-04), its dialogs and its versions (VH-01, VH-02).
    loadHistoryPanel(),
    loadVersionDialogs(),
    loadVersionHistoryState(),
    // Links that hold a schema (PG-04).
    loadDiagramLinkOpening(),
    loadLinkProblemDialog(),
    loadOpenedLinkLog(),
    // The check editors in the Tables list (CO-20).
    loadCheckEditor(),
    // The Schema field in the Inspector (DB-09).
    loadSchemaFieldEditor(),
    // Compare mode (VH-05).
    loadCompareMode(),
    // The playground on a server keeps its versions in the browser too (PG-01).
    loadBrowserVersions(),
    ...(isServerMode
      ? [
          loadServerVersions(),
          preloadCode("/draw"),
          preloadCode("/draw/d/[id]"),
          preloadCode("/draw/d/[id]/versions/[versionId]"),
          preloadCode("/draw/d/[id]/docs/[...tablePath]"),
        ]
      : []),
    // Moving a playground diagram to an account (PG-03).
    loadSaveToAccount?.(),
    // Share and Manage access (SH-02).
    loadShareControls?.(),
    loadManageAccessDialog?.(),
    // The snapshot link (PG-07).
    loadSnapshotShare(),
    loadSnapshotDialog(),
    loadSnapshotLinkMaker(),
    // The server's start page, which the static build does not have.
    loadDashboardStartPage?.(),
  ]);
  // Marks the page once everything is loaded; the offline end-to-end tests wait for it.
  document.documentElement.dataset.appCodePrefetched = "true";
}

/** Starts the prefetch once the browser is idle, so the first page's load is not slowed. */
export function prefetchAppCodeWhenIdle(): void {
  const start = () => void prefetchAppCode();
  if ("requestIdleCallback" in globalThis) {
    requestIdleCallback(start, { timeout: 2000 });
  } else {
    setTimeout(start, 500);
  }
}
