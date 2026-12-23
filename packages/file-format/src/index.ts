// @dbtablesketch/file-format: reads, upgrades, validates and writes DBTableSketch diagram files
// (docs/plans/06-data-model.md, File format; docs/plans/10-architecture.md, File format). Pure
// functions, no I/O: the temporary TypeScript core uses them for `open` and `serialize`, and the
// Rust core's format module follows the same schema and fixtures.
export { diagramFileName, isDiagramFileName } from "./file-name";
export { currentFormatVersion, fileExtension, fileMimeType, formatName } from "./format";
export { knownDiagramParts } from "./known-parts";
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
