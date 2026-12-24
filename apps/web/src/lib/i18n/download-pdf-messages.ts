// What the app says around the data dictionary's PDF (DC-05.1, EX-09), in the docs' bar and in the
// editor. The strings inside the file are in data-dictionary-messages.ts, which loads with its writer.
export const downloadPdfMessages = {
  download: "Download PDF",
  preparing: "Preparing the PDF…",
  downloaded: (fileName: string) => `Downloaded ${fileName}`,
  /** The writer and its fonts load with the first PDF (DC-05.4), so it may be the connection. */
  couldNotWrite: "The PDF could not be written. If you are offline, connect and try again.",
};
