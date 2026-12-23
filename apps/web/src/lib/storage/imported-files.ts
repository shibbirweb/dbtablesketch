// The files the core reads into a new diagram (PG-09.1, D5 of the DBML import plan): SQL, DBML and
// a Rails schema.rb. They are recognised by their name here, and the core then detects what the text
// is, so a file that only has the name is refused by the core with its reason. Saving never writes
// over one of them: the diagram made from it is a file of its own.

/** The extensions of the files the core reads into a new diagram. */
export const importedFileExtensions = [".sql", ".dbml", ".rb"] as const;

/** The extension of an imported file (any letter case), or undefined for any other file. */
function importedFileExtension(fileName: string): string | undefined {
  const lowerCaseName = fileName.toLowerCase();
  return importedFileExtensions.find((extension) => lowerCaseName.endsWith(extension));
}

/** Whether the core reads a file with this name into a new diagram. */
export function isImportedFileName(fileName: string): boolean {
  return importedFileExtension(fileName) !== undefined;
}

/**
 * What the diagram made from an imported file is called: `shop.sql` gives `shop` and `schema.rb`
 * gives `schema`. Undefined for any other file, whose diagram has a name of its own.
 */
export function importedDiagramName(fileName: string): string | undefined {
  const extension = importedFileExtension(fileName);
  return extension === undefined ? undefined : fileName.slice(0, -extension.length);
}
