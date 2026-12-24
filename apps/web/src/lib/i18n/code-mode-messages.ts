// The words of code mode (CM-01 to CM-12), apart from `en.ts` since the start page shows none.
export const codeModeMessages = {
  region: "Code",
  editorLabel: "DBML code",
  editorHelp: "Press Escape to leave the editor, then Tab to go on.",
  readOnly: "Read only",
  hideEditor: "Hide the code editor",
  resizeEditor: "Resize the code editor",
  loading: "Loading the code editor",
  notLoaded: "The code editor could not be loaded.",
  tryAgain: "Try again",
  // The canvas table menu (CM-07.1).
  showInCode: "Show in code",
  // Errors and notices (CM-05), and the canvas while there are errors (CM-04.7).
  errorCount: (count: number) => (count === 1 ? "1 error" : `${count} errors`),
  errorCountSaid: (count: number) =>
    count === 1 ? "1 error in the code" : `${count} errors in the code`,
  noErrorsSaid: "No errors in the code",
  problemList: "Errors and notices in the code",
  severities: { error: "Error", notice: "Notice" },
  schemaPaused: "Fix the errors in the code to edit the schema on the canvas.",
  notChecked: "The code could not be checked, so the diagram does not follow it for now.",
  // The editor's buttons and menu (CM-08.2, CM-10.2, CM-11).
  actions: {
    format: "Format code",
    formatNeedsNoErrors: "Fix the errors to format the code.",
    formatNotDone: "The code changed while it was formatted. Try again.",
    download: "Download the code",
    downloadedWithErrors: (fileName: string, count: number) =>
      `Downloaded ${fileName}. The code has ${count === 1 ? "1 error" : `${count} errors`}.`,
    more: "More code actions",
    copyLink: "Copy DBML link",
    link: {
      copied: "DBML link copied",
      notCopied: "The DBML link was not copied",
      copyByHand: "This browser does not allow it here. Download the code and send the file.",
    },
    linkNeedsNoErrors: "Fix the errors to copy a link to the code.",
    nothingToLink: "There is no code to link to yet.",
    tooLargeForLink: "This diagram is too large for a link.",
    saveToFile: "Save to file",
    snapshotLink: "Snapshot link",
  },
  // The View menu and the command palette (CM-02.3).
  viewCommands: { canvas: "Canvas view", code: "Code view", split: "Split view" },
};
