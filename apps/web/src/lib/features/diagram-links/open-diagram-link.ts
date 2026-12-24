// Opens a link that holds a schema (PG-04): a short core session makes a new diagram, reads the
// link's text into it and gives its bytes for the editor to open unsaved, so nothing is stored in
// the browser or on the server before the first Save (PG-04.4). The start page loads this file on
// demand (load-diagram-links.ts).
import type { Operation } from "@dbtablesketch/core-protocol";

import { newObjectId } from "#lib/core";
import { problemMessage } from "#lib/features/canvas-ui/import-dialog/import-flow.svelte.ts";
import type { ImportReading } from "#lib/features/canvas-ui/import-dialog/import-source.ts";
import {
  defaultDialect,
  importTextIntoNewDiagram,
  type DiagramText,
} from "#lib/features/diagrams/new-diagram-from-text.ts";
import type { LinkedDiagramFile } from "#lib/features/diagrams/opened-files.ts";
import type { PendingImport } from "#lib/features/diagrams/pending-imports.ts";
import { diagramFileName } from "#lib/features/diagrams/save-places.ts";
import { parseGithubAddress } from "#lib/features/import-export/github-address.ts";
import {
  fetchGithubFile,
  findGithubSchemaFiles,
  type FetchFunction,
} from "#lib/features/import-export/github-schema-files.ts";
import { diagramLinkMessages } from "#lib/i18n/diagram-link-messages.ts";
import { editorMessages } from "#lib/i18n/editor-messages.ts";
import { messages } from "#lib/i18n/en.ts";
import type { CoreSession } from "#lib/state/core-session.svelte.ts";
import { snapStep } from "#lib/state/layout-state.svelte.ts";
import { giveDocumentNewId } from "#lib/storage/diagram-document.ts";
import { importedDiagramName } from "#lib/storage/imported-files.ts";

import { readDiagramLink, type DiagramLink, type DiagramLinkAddress } from "./diagram-link.ts";
import { changesProblem, readLinkChanges } from "./link-changes.ts";
import { readSnapshotData } from "./snapshot-link.ts";

export { diagramLinkMessages };

const diagramFileExtension = ".dbts.json";

/** Why a link opened nothing; the reading when the text was read but holds nothing to draw. */
export type DiagramLinkProblem = { message: string; reading: ImportReading | null };

export type OpenedDiagramLink = {
  diagramId: string;
  /** The new diagram, for the editor to open unsaved. */
  file: LinkedDiagramFile;
  /** The Import dialog the editor opens first, to pick one of a repository's schema files. */
  pendingImport: PendingImport | null;
  /** What to tell about the link itself: an unknown `?driver=` (PG-04.1). */
  notice: string | null;
};

export type DiagramLinkResult =
  { ok: true; opened: OpenedDiagramLink } | { ok: false; problem: DiagramLinkProblem };

type OpenDiagramLinkOptions = {
  /** Starts a short-lived core session, closed once the diagram is made. */
  startSession: () => Promise<CoreSession>;
  /** Aborted when the link is no longer wanted. */
  signal: AbortSignal;
  fetchFile?: FetchFunction;
};

/** Reads the address's link into a new diagram, or says why it cannot. */
export async function openDiagramLink(
  address: DiagramLinkAddress,
  options: OpenDiagramLinkOptions,
): Promise<DiagramLinkResult> {
  const link = readDiagramLink(address);
  if (link === null || link === "wrong_link") {
    return failure(diagramLinkMessages.wrongLink);
  }
  try {
    if (link.kind === "patch") {
      return await openChanges(link, options);
    }
    if (link.kind === "snapshot") {
      return await openSnapshot(link, options);
    }
    const input = link.kind === "gh" ? await readGithubInput(link, options) : textInput(link);
    if (typeof input === "string") {
      return failure(input);
    }
    return await inShortSession(options, (session) =>
      input === null ? openForPicking(session, link) : openInput(session, link, input),
    );
  } catch (error) {
    return failure(problemMessage(error));
  }
}

/** Runs `open` in a core session of its own, closed afterwards. */
async function inShortSession(
  { startSession }: OpenDiagramLinkOptions,
  open: (session: CoreSession) => Promise<DiagramLinkResult>,
): Promise<DiagramLinkResult> {
  const session = await startSession();
  try {
    return await open(session);
  } finally {
    session.close();
  }
}

/** Makes a link's changes on a new diagram as one step (PG-04.3); one that fails opens nothing. */
async function openChanges(
  link: DiagramLink,
  options: OpenDiagramLinkOptions,
): Promise<DiagramLinkResult> {
  const changes = readLinkChanges(link.text);
  if (!changes.ok) {
    return failure(changes.message);
  }
  return inShortSession(options, (session) => applyChanges(session, link, changes.operations));
}

async function applyChanges(
  session: CoreSession,
  link: DiagramLink,
  operations: Operation[],
): Promise<DiagramLinkResult> {
  const diagramId = await session.create(
    messages.newDiagramDialog.defaultName,
    link.dialect ?? defaultDialect,
  );
  try {
    await session.applyPatch(diagramLinkMessages.changes.label, operations, snapStep);
  } catch (error) {
    return failure(changesProblem(error) ?? problemMessage(error));
  }
  // A change may have named the diagram.
  const { name: diagramName } = await session.summary();
  return {
    ok: true,
    opened: await openedAs(session, link, { diagramId, diagramName, reading: null }),
  };
}

/**
 * Opens a snapshot's diagram as a new one with an id of its own (PG-07.1), so it never takes the
 * place of the diagram it was made from. The core reads it first, so a changed link opens nothing.
 */
async function openSnapshot(
  link: DiagramLink,
  options: OpenDiagramLinkOptions,
): Promise<DiagramLinkResult> {
  const document = await readSnapshotData(link.text);
  if (document === null) {
    return failure(diagramLinkMessages.wrongSnapshot);
  }
  return inShortSession(options, async (session) => {
    const diagramId = newObjectId();
    let bytes: ArrayBuffer;
    try {
      bytes = giveDocumentNewId(document, diagramId);
      await session.open(bytes, "dbtablesketch");
    } catch {
      return failure(diagramLinkMessages.wrongSnapshot);
    }
    await session.requireTableCap();
    const { name: diagramName } = await session.summary();
    const file: LinkedDiagramFile = {
      name: diagramFileName(diagramName),
      bytes,
      handle: null,
      stamp: null,
      openedLink: { reading: null },
    };
    return { ok: true, opened: { diagramId, file, pendingImport: null, notice: null } };
  });
}

function failure(message: string, reading: ImportReading | null = null): DiagramLinkResult {
  return { ok: false, problem: { message, reading } };
}

function textInput(link: DiagramLink): DiagramText {
  return {
    diagramName: messages.newDiagramDialog.defaultName,
    bytes: new TextEncoder().encode(link.text).buffer as ArrayBuffer,
    format: link.kind === "dbml" ? "dbml" : "sql",
  };
}

/**
 * Fetches the file a GitHub link names, or a repository's only schema file. Null when the
 * repository has several, to pick one of (IM-16.2); the message when it is no GitHub address.
 */
async function readGithubInput(
  link: DiagramLink,
  { signal, fetchFile = (url, request) => fetch(url, request) }: OpenDiagramLinkOptions,
): Promise<DiagramText | string | null> {
  const address = parseGithubAddress(link.text);
  if (address === null) {
    return editorMessages.importDialog.github.unknownAddress;
  }
  const request = { fetchFile, signal };
  const files =
    address.kind === "file" ? [address.file] : await findGithubSchemaFiles(address, request);
  const [file] = files;
  if (file === undefined || files.length > 1) {
    return null;
  }
  const bytes = await fetchGithubFile(file, request);
  const fileName = file.path.split("/").at(-1) ?? file.path;
  return { diagramName: diagramNameOf(fileName), bytes };
}

function diagramNameOf(fileName: string): string {
  if (fileName.toLowerCase().endsWith(diagramFileExtension)) {
    return fileName.slice(0, -diagramFileExtension.length);
  }
  return importedDiagramName(fileName) ?? fileName;
}

/** An empty diagram whose editor opens the Import dialog on the link's repository (IM-16.2). */
async function openForPicking(session: CoreSession, link: DiagramLink): Promise<DiagramLinkResult> {
  const diagramName = messages.newDiagramDialog.defaultName;
  const diagramId = await session.create(diagramName, link.dialect ?? defaultDialect);
  const opened = await openedAs(session, link, { diagramId, diagramName, reading: null });
  return {
    ok: true,
    opened: { ...opened, pendingImport: { file: null, githubAddress: link.text } },
  };
}

/** Reads the text into a new diagram, laid out by the core (CV-06.3). */
async function openInput(
  session: CoreSession,
  link: DiagramLink,
  input: DiagramText,
): Promise<DiagramLinkResult> {
  const { diagramId, reading, hasContent } = await importTextIntoNewDiagram(
    session,
    input,
    link.dialect,
  );
  if (!hasContent) {
    return failure(editorMessages.importDialog.nothingToImport, reading);
  }
  const { diagramName } = input;
  return { ok: true, opened: await openedAs(session, link, { diagramId, diagramName, reading }) };
}

async function openedAs(
  session: CoreSession,
  link: DiagramLink,
  diagram: { diagramId: string; diagramName: string; reading: ImportReading | null },
): Promise<OpenedDiagramLink> {
  const { diagramId, diagramName, reading } = diagram;
  const file: LinkedDiagramFile = {
    name: diagramFileName(diagramName),
    bytes: await session.serialize({ markSaved: false }),
    handle: null,
    stamp: null,
    openedLink: { reading },
  };
  return { diagramId, file, pendingImport: null, notice: driverNotice(link) };
}

/** What to say when the app does not know the `?driver=`: changes hold no text to detect from. */
function driverNotice({ kind, unknownDriver }: DiagramLink): string | null {
  if (unknownDriver === null) {
    return null;
  }
  return kind === "patch"
    ? diagramLinkMessages.changes.unknownDriver(unknownDriver)
    : diagramLinkMessages.unknownDriver(unknownDriver);
}
