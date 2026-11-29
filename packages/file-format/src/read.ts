// Reads a diagram file (docs/plans/06-data-model.md, File format): parse, check the format and
// version, upgrade older files (CR-06.2), open newer ones read-only (CR-06.3) and validate.
import type { Diagram } from "@dbtablesketch/core-protocol";

import { currentFormatVersion, formatName } from "./format";
import { lenientSchemaProblems, schemaProblems } from "./schema";
import { upgradeDocument } from "./upgrade";
import {
  upgradeSteps as shippedUpgradeSteps,
  type DocumentJson,
  type UpgradeStep,
} from "./upgrade-steps";

export type FileProblemCode =
  | "not_json"
  | "not_a_diagram"
  | "invalid_version"
  | "missing_upgrade"
  | "invalid_document"
  | "unreadable_newer_version";

export type FileProblem = {
  code: FileProblemCode;
  /** One sentence for the person opening the file. */
  message: string;
  /** Where the problems are, such as `/schema/tables/0/name: must be string`. */
  details: string[];
};

export type ReadDiagramResult =
  | {
      ok: true;
      diagram: Diagram;
      /** True for a file from a newer format_version: show it, never edit or save it. */
      readOnly: boolean;
      /** The version the file had when it was upgraded, otherwise null. */
      upgradedFrom: number | null;
      warnings: string[];
    }
  | { ok: false; problem: FileProblem };

export type ReadDiagramOptions = {
  /** The upgrade steps to use; the shipped registry unless a test brings its own. */
  upgradeSteps?: readonly UpgradeStep[];
};

function failure(
  code: FileProblemCode,
  message: string,
  details: string[] = [],
): ReadDiagramResult {
  return { ok: false, problem: { code, message, details } };
}

const byteOrderMark = String.fromCharCode(0xfeff);

function decodeText(content: string | ArrayBuffer | Uint8Array): string | null {
  if (typeof content === "string") {
    return content.startsWith(byteOrderMark) ? content.slice(1) : content;
  }
  try {
    // TextDecoder drops a leading byte order mark itself.
    return new TextDecoder("utf-8", { fatal: true }).decode(content);
  } catch {
    return null;
  }
}

function isDocumentJson(value: unknown): value is DocumentJson {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** Reads the bytes or text of a `.dbts.json` file into a diagram of the current format version. */
export function readDiagramFile(
  content: string | ArrayBuffer | Uint8Array,
  options: ReadDiagramOptions = {},
): ReadDiagramResult {
  const text = decodeText(content);
  if (text === null) {
    return failure("not_json", "The file is not text in UTF-8, so it is not a diagram file.");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return failure("not_json", "The file is not valid JSON.", [(error as Error).message]);
  }
  if (!isDocumentJson(parsed) || parsed.format !== formatName) {
    return failure("not_a_diagram", `The file is JSON, but not a DBTableSketch diagram.`);
  }
  const version = parsed.format_version;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 0) {
    return failure(
      "invalid_version",
      "The diagram file has no valid format_version (a whole number of 0 or more).",
    );
  }

  if (version > currentFormatVersion) {
    const problems = lenientSchemaProblems(parsed);
    if (problems.length > 0) {
      return failure(
        "unreadable_newer_version",
        `The diagram was saved by a newer version of DBTableSketch (file format version ${version}; this app reads up to version ${currentFormatVersion}) and cannot be shown. Update DBTableSketch to open it.`,
        problems,
      );
    }
    return {
      ok: true,
      diagram: parsed as Diagram,
      readOnly: true,
      upgradedFrom: null,
      warnings: [
        `The diagram was saved by a newer version of DBTableSketch (file format version ${version}; this app reads up to version ${currentFormatVersion}). It is open read-only: update DBTableSketch to edit it.`,
      ],
    };
  }

  let document = parsed;
  const warnings: string[] = [];
  if (version < currentFormatVersion) {
    const upgraded = upgradeDocument(
      parsed,
      currentFormatVersion,
      options.upgradeSteps ?? shippedUpgradeSteps,
    );
    if (!upgraded.ok) {
      return failure(
        "missing_upgrade",
        `The diagram uses file format version ${version}, which this app cannot upgrade (no step from version ${upgraded.missingFromVersion}).`,
      );
    }
    document = upgraded.document;
    warnings.push(
      `The diagram was saved in file format version ${version}; it was upgraded to version ${currentFormatVersion} and will be saved in that version.`,
    );
  }

  const problems = schemaProblems(document);
  if (problems.length > 0) {
    return failure(
      "invalid_document",
      "The diagram file is damaged or was changed by hand: it does not follow the DBTableSketch file format.",
      problems,
    );
  }
  return {
    ok: true,
    diagram: document as Diagram,
    readOnly: false,
    upgradedFrom: version < currentFormatVersion ? version : null,
    warnings,
  };
}
