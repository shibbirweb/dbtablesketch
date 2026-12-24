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
  // The View menu and the command palette (CM-02.3).
  viewCommands: { canvas: "Canvas view", code: "Code view", split: "Split view" },
};
