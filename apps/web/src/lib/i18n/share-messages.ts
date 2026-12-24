// The words of sharing a diagram as its owner (SH-02, DM-09), apart from `en.ts` since the start
// page does not need them. The page a visitor sees has its own (sharing-messages.ts).
export const shareMessages = {
  share: "Share",
  manageAccess: "Manage access",
  copyLink: "Copy link",
  linkCopied: "Link copied",
  linkNotCopied: "The link was not copied",
  copyByHand: "This browser does not allow it here. Select the link and copy it by hand.",
  /** Why the other entries of the menu are disabled. */
  publicFirst: "Make the diagram public to share it.",
  dialogText: "Choose who can look at this diagram. Nobody else can change it.",
  generalAccess: "General access",
  /** The same choice in Diagram settings (SH-02.5). */
  viewAccess: "View access",
  viewAccessHint:
    "Not part of the diagram itself: it changes with Apply, and undo leaves it as it is.",
  visibility: {
    private: "Private",
    public: "Public",
  },
  visibilityHints: {
    private: "Only you can open it",
    public: "Anyone with the link can view it",
  },
  link: "Link",
  copy: "Copy",
  linkHint: "Visitors see every change once it is saved.",
  notChanged: "The access was not changed",
  newLink: "New link",
  newLinkTitle: "Make a new link?",
  newLinkText: "The current link and its embeds stop working.",
  newLinkMade: "New link made",
  newLinkFailed: "The new link was not made",
  cancel: "Cancel",
  /** Why a dialog of the menu did not open. */
  tryAgain: "Check the connection to the server and try again.",
  /** Share > Embed (SH-03.1). */
  embed: {
    menuItem: "Embed",
    title: "Embed the diagram",
    text: "Show the diagram in another web page. It can be looked at there, not changed, and it follows every save.",
    content: "What to show",
    contents: { canvas: "Canvas", docs: "Docs" },
    preview: "Preview of the embed",
    snippet: "HTML for the page",
    copied: "HTML copied",
    notCopied: "The HTML was not copied",
    copyByHand: "This browser does not allow it here. Select the HTML and copy it by hand.",
    notLoaded: "Embed could not be opened",
  },
  /** Share > Copy as Markdown (SH-04.1). */
  markdown: {
    menuItem: "Copy as Markdown",
    title: "Copy as Markdown",
    text: "Show the diagram in a README, a pull request or an issue. The image follows every save.",
    link: "Link",
    imageWithLink: "Image with link",
    copyLink: "Copy the link",
    copyImageWithLink: "Copy the image with link",
    copied: "Markdown copied",
    notCopied: "The Markdown was not copied",
    copyByHand: "This browser does not allow it here. Select the Markdown and copy it by hand.",
    notLoaded: "Copy as Markdown could not be opened",
  },
  /** The badge beside the diagram's name (DM-09.1). */
  publicBadge: "Public diagram, manage access",
};
