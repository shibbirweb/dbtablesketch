// The words of moving a playground diagram to an account (PG-03), loaded with the move itself. The
// button's label is in editor-messages.ts, since the editor shows it from the start.
export const saveToAccountMessages = {
  saved: "Saved to your account",
  /** What the message adds when the browser still has a copy. */
  browserCopy: {
    removed: undefined,
    kept_for_versions: "The versions are still with the copy in this browser.",
    not_removed: "The copy in this browser could not be removed. You can delete it from the list.",
  },
  notSignedIn: "You are not signed in.",
  tooLarge: (reason: string, size: string) => `${reason} It is ${size}.`,
  versionsTitle: "Save without the versions?",
  versionsDescription: (versionCount: number) =>
    `Your account gets the diagram as it is now. Its ${
      versionCount === 1 ? "version stays" : `${versionCount} versions stay`
    } in this browser, with the copy last saved here.`,
  cancel: "Cancel",
  save: "Save to account",
};
