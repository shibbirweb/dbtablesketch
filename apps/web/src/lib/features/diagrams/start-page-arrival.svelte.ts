// What a start page (the browser's list or the server's dashboard) does with the address it is
// opened with: a link that holds a schema opens as a new diagram (PG-04), a driver link starts one
// (DB-05.1), `?new` opens the New diagram dialog (NV-05.1), and entering the app reopens the
// diagram open last (PG-08.9).
import { onDestroy } from "svelte";

import type { Dialect } from "@dbtablesketch/core-protocol";
import { toast } from "@dbtablesketch/ui/components/ui/sonner/index.js";

import { afterNavigate, goto, replaceState } from "$app/navigation";
import { page } from "$app/state";

import { loadDiagramLinkOpening } from "#lib/features/diagram-links/load-diagram-links.ts";
import type { DiagramLinkProblem } from "#lib/features/diagram-links/open-diagram-link.ts";
import { messages } from "#lib/i18n/en.ts";
import type { DiagramPlace } from "#lib/storage/diagram-place.ts";

import { dialectOfDriverLink, driverSearchParameter, type DriverLink } from "./driver-link.ts";
import { diagramToReopen } from "./last-diagram.ts";
import { asksForNewDiagram, newDiagramSearchParameter } from "./new-diagram-link.ts";
import type { OpenedFileHandOff } from "./opened-files.ts";
import type { PendingImportHandOff } from "./pending-imports.ts";
import { addressWithout } from "./start-page-address.ts";
import { shortSessionStarter } from "./start-short-session.ts";

export type StartPageArrivalOptions = {
  place: DiagramPlace;
  handOff: OpenedFileHandOff;
  pendingImports: PendingImportHandOff;
  openNewDiagramDialog: () => void;
  /** Creates a driver link's diagram with the default name and opens it in place of this page. */
  startDiagram: (dialect: Dialect) => Promise<void>;
  isReopenLastDiagramOn: () => boolean;
  /** The ids of the diagrams on the list, read when they are not yet. */
  listedDiagramIds: () => Promise<string[]>;
};

export type StartPageArrival = {
  /** What the page says while a link is being opened; null when none is. */
  readonly linkStatus: string | null;
  linkProblem: DiagramLinkProblem | null;
  /** Opens the link in the address's hash; false when the address has none. */
  openLinkInHash: () => boolean;
};

/** Called while the page's component is created, since it follows the page's navigations. */
export function followStartPageArrival(options: StartPageArrivalOptions): StartPageArrival {
  const { place } = options;
  let linkStatus = $state<string | null>(null);
  let linkProblem = $state.raw<DiagramLinkProblem | null>(null);
  /** Stops the link being opened, when another one comes or the page is left. */
  let linkOpening: AbortController | null = null;
  onDestroy(() => linkOpening?.abort());

  afterNavigate(({ type }) => {
    // PG-04: a link that holds a schema wins over everything else, also when signing in led here.
    if (openLinkInHash()) {
      return;
    }
    // PG-08.9: only entering the app reopens the diagram open last; the logo and File > Close
    // reach the list by client navigation, which is never "enter".
    const isEntering = type === "enter";
    if (isEntering) {
      // DB-05.1: a driver link starts a new diagram and wins over reopening the last one.
      const driverLink = dialectOfDriverLink(page.url);
      if (driverLink) {
        startFromDriverLink(driverLink);
        return;
      }
    }
    // NV-05.1: File > New reaches the list by client navigation with `?new`; an address typed
    // with it enters the app the same way. Either opens the New diagram dialog, not the last one.
    if (asksForNewDiagram(page.url)) {
      takeOffAddress(newDiagramSearchParameter);
      options.openNewDiagramDialog();
      return;
    }
    if (isEntering && options.isReopenLastDiagramOn()) {
      void reopenLastDiagram();
    }
  });

  function openLinkInHash(): boolean {
    if (window.location.hash.length <= 1) {
      return false;
    }
    void openLink();
    return true;
  }

  /** Opens the link in the address's hash as a new, unsaved diagram, or says why not (PG-04). */
  async function openLink(): Promise<void> {
    // eslint-disable-next-line svelte/prefer-svelte-reactivity -- read once, never shown
    const linkAddress = new URL(window.location.href);
    // The hash goes first, so a reload or Back never makes a second diagram (PG-04.5).
    takeOffAddress(driverSearchParameter, newDiagramSearchParameter);
    linkOpening?.abort();
    const opening = new AbortController();
    linkOpening = opening;
    linkProblem = null;
    try {
      const { diagramLinkMessages, openDiagramLink } = await loadDiagramLinkOpening();
      if (opening.signal.aborted) {
        return;
      }
      linkStatus = diagramLinkMessages.opening;
      const result = await openDiagramLink(linkAddress, {
        startSession: shortSessionStarter(place),
        signal: opening.signal,
      });
      if (opening.signal.aborted) {
        return;
      }
      if (!result.ok) {
        linkProblem = result.problem;
        return;
      }
      const { diagramId, file, pendingImport, notice } = result.opened;
      if (notice !== null) {
        toast.info(notice);
      }
      options.handOff.put(diagramId, file);
      if (pendingImport) {
        options.pendingImports.put(diagramId, pendingImport);
      }
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
      await goto(place.diagramPath(diagramId), { replaceState: true });
    } catch (error) {
      toast.error(messages.newDiagramDialog.notCreated, {
        description: (error as Error).message,
      });
    } finally {
      if (linkOpening === opening) {
        linkStatus = null;
      }
    }
  }

  /** The hash and the parameters go before anything else, so a reload or Back never does the same again. */
  function takeOffAddress(...searchParameters: string[]): void {
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- this page's own address, already resolved
    replaceState(addressWithout(window.location.href, searchParameters), page.state);
  }

  function startFromDriverLink(driverLink: DriverLink): void {
    takeOffAddress(driverSearchParameter);
    if (!driverLink.isKnown) {
      toast.info(messages.driverLink.unknownDriver(driverLink.driver));
    }
    void options.startDiagram(driverLink.dialect);
  }

  async function reopenLastDiagram(): Promise<void> {
    const diagramId = diagramToReopen(await options.listedDiagramIds(), place);
    if (diagramId) {
      // eslint-disable-next-line svelte/no-navigation-without-resolve -- the place's address, resolved
      await goto(place.diagramPath(diagramId), { replaceState: true });
    }
  }

  return {
    get linkStatus() {
      return linkStatus;
    },
    get linkProblem() {
      return linkProblem;
    },
    set linkProblem(problem) {
      linkProblem = problem;
    },
    openLinkInHash,
  };
}
