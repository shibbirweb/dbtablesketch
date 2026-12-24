// Opens a link that holds a schema (PG-04): a short core session makes a new diagram, reads the
// link's text into it and gives its bytes for the editor to open unsaved, so nothing is stored in
// the browser or on the server before the first Save (PG-04.4). The start page loads this file on
// demand (load-diagram-links.ts).
import type { Dialect, InputFormat } from "@dbtablesketch/core-protocol";

import {
  hasImportableObjects,
  problemMessage,
} from "#lib/features/canvas-ui/import-dialog/import-flow.svelte.ts";
import type { ImportReading } from "#lib/features/canvas-ui/import-dialog/import-source.ts";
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
import { importedDiagramName } from "#lib/storage/imported-files.ts";

import { readDiagramLink, type DiagramLink, type DiagramLinkAddress } from "./diagram-link.ts";

export { diagramLinkMessages };

/** The dialect of a new diagram until the text says another. */
const defaultDialect: Dialect = "mysql";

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

/** A text to read into a new diagram; the core detects the format when it is left out. */
type LinkInput = { diagramName: string; bytes: ArrayBuffer; format?: InputFormat };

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
    const input = link.kind === "gh" ? await readGithubInput(link, options) : textInput(link);
    if (typeof input === "string") {
      return failure(input);
    }
    const session = await options.startSession();
    try {
      return input === null
        ? await openForPicking(session, link)
        : await openInput(session, link, input);
    } finally {
      session.close();
    }
  } catch (error) {
    return failure(problemMessage(error));
  }
}

function failure(message: string, reading: ImportReading | null = null): DiagramLinkResult {
  return { ok: false, problem: { message, reading } };
}

function textInput(link: DiagramLink): LinkInput {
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
): Promise<LinkInput | string | null> {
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
  return openedAs(session, link, { diagramId, diagramName, reading: null });
}

/** Reads the text into a new diagram, laid out by the core (CV-06.3). */
async function openInput(
  session: CoreSession,
  link: DiagramLink,
  { diagramName, bytes, format }: LinkInput,
): Promise<DiagramLinkResult> {
  let diagramId = await session.create(diagramName, link.dialect ?? defaultDialect);
  let reading = await session.parseImport(bytes, format, link.dialect ?? undefined);
  if (link.dialect === null && reading.dialect !== defaultDialect) {
    // A diagram has its dialect from the start, so the text is read again into one that has the
    // detected dialect.
    const { dialect } = reading;
    await session.discardImport(reading.import_id);
    diagramId = await session.create(diagramName, dialect);
    reading = await session.parseImport(bytes, format, dialect);
  }
  if (!hasImportableObjects(reading.stats)) {
    return failure(editorMessages.importDialog.nothingToImport, reading);
  }
  await session.applyImport(reading.import_id, "keep_both", snapStep);
  return openedAs(session, link, { diagramId, diagramName, reading });
}

async function openedAs(
  session: CoreSession,
  link: DiagramLink,
  diagram: { diagramId: string; diagramName: string; reading: ImportReading | null },
): Promise<DiagramLinkResult> {
  const { diagramId, diagramName, reading } = diagram;
  const file: LinkedDiagramFile = {
    name: diagramFileName(diagramName),
    bytes: await session.serialize({ markSaved: false }),
    handle: null,
    stamp: null,
    openedLink: { reading },
  };
  return {
    ok: true,
    opened: {
      diagramId,
      file,
      pendingImport: reading === null ? { file: null, githubAddress: link.text } : null,
      notice:
        link.unknownDriver === null ? null : diagramLinkMessages.unknownDriver(link.unknownDriver),
    },
  };
}
