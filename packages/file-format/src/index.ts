// @dbtablesketch/file-format: reads, upgrades, validates and writes DBTableSketch diagram files
// (docs/plans/06-data-model.md, File format; docs/plans/10-architecture.md, File format). Pure
// functions, no I/O: the temporary TypeScript core uses them for `open` and `serialize`, and the
// Rust core's format module follows the same schema and fixtures. This file brings the schema's
// validator (about 45 KB gzip), so the start page loads it only once a file is read (PF-03.1); the
// format's constants have an entry of their own, `./format`, as has what only comparing needs,
// `./both-sides` and `./known-parts`.
export { diagramFileName, isDiagramFileName } from "./file-name";
export { currentFormatVersion, fileExtension, fileMimeType, formatName } from "./format";
export {
  readDiagramFile,
  type FileProblem,
  type FileProblemCode,
  type ReadDiagramOptions,
  type ReadDiagramResult,
} from "./read";
export { lenientSchemaProblems, schema, schemaProblems } from "./schema";
export { upgradeDocument, upgradeStepProblems, type UpgradeResult } from "./upgrade";
export { upgradeSteps, type DocumentJson, type UpgradeStep } from "./upgrade-steps";
export { writeDiagramFile } from "./write";
