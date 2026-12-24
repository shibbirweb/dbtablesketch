// The strings of links that hold a schema (PG-04). They are a file of their own because only
// opening such a link needs them, and the start page's first load has a budget (PF-03.1): it
// loads this file on demand.
export const diagramLinkMessages = {
  opening: "Opening the link...",
  problemTitle: "The link was not opened",
  problemDescription: "No diagram was created.",
  /** A link with no known key, with two, or whose text is empty or badly encoded (PG-04.5). */
  wrongLink: "This link could not be opened.",
  /** A snapshot link whose data cannot be read (PG-07.1). */
  wrongSnapshot:
    "This link could not be opened. Part of it may be missing: copy the whole link and try again.",
  unknownDriver: (driver: string) =>
    `"${driver}" is not a database DBTableSketch knows, so the database is detected from the text.`,
  /** A link with changes (PG-04.3). */
  changes: {
    /** The undo step's name. */
    label: "Open a link",
    notJson: (reason: string) => `The changes in this link are not valid JSON: ${reason}`,
    wrongShape: 'The changes in this link must be written as { "ops": [...] }, with at least one.',
    tooDeep: "The changes in this link are nested too deep.",
    tooLarge: "The input is over the 10 MB import limit",
    noName: 'it has no name in "op"',
    failed: (place: number, reason: string) => `Change ${place} could not be made: ${reason}`,
    unknownDriver: (driver: string) =>
      `"${driver}" is not a database DBTableSketch knows, so the diagram is for MySQL.`,
  },
  logTitle: "Diagram opened from a link",
  logDescription: "Some of the schema was read differently than written, or skipped.",
  close: "Close",
};
