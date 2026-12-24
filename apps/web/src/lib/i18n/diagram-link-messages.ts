// The strings of links that hold a schema (PG-04). They are a file of their own because only
// opening such a link needs them, and the start page's first load has a budget (PF-03.1): it
// loads this file on demand.
export const diagramLinkMessages = {
  opening: "Opening the link...",
  problemTitle: "The link was not opened",
  problemDescription: "No diagram was created.",
  /** A link with no known key, with two, or whose text is empty or badly encoded (PG-04.5). */
  wrongLink: "This link could not be opened.",
  unknownDriver: (driver: string) =>
    `"${driver}" is not a database DBTableSketch knows, so the database is detected from the text.`,
  logTitle: "Diagram opened from a link",
  logDescription: "Some of the schema was read differently than written, or skipped.",
  close: "Close",
};
