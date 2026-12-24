// The strings that only the data dictionary's PDF has (DC-05); what it shares with the docs' pages is
// in docs-messages.ts. The worker that writes the file loads both, so they are small.
export const dataDictionaryMessages = {
  title: "Data dictionary",
  contents: "Contents",
  database: "Database",
  exported: "Exported",
  counts: { tables: "Tables", columns: "Columns", relationships: "Relationships" },
  values: "Values",
  relationshipFields: {
    columns: "Columns",
    references: "References",
    referencedBy: "Referenced by",
    kind: "Kind",
    name: "Name",
    onDelete: "On delete",
    onUpdate: "On update",
  },
  /** On the cover, when the fonts lack characters (they are drawn as a box, and copy as they are). */
  missingCharacters: (count: number, codes: readonly string[]) =>
    `${count === 1 ? "1 character is" : `${count.toLocaleString("en")} characters are`} not in this file's fonts and shown as a box: ` +
    `${codes.join(", ")}${count > codes.length ? ` and ${(count - codes.length).toLocaleString("en")} more` : ""}. ` +
    "Copied text still has them.",
  couldNotWrite: "The PDF could not be written.",
};
