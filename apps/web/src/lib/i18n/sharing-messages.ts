// The words of a shared diagram's page (SH-01.5, SH-03.7), apart from `en.ts` since only that page
// loads them.
export const sharingMessages = {
  bar: "Shared diagram",
  viewOnly: "View only",
  openInEditor: "Open in editor",
  /** To the shared docs (DC-06.1). */
  docs: "Docs",
  notShared: "This diagram is not shared.",
  notSharedPageTitle: "Not shared",
  notOpenedTitle: "The diagram could not be opened",
  triedAgain: "This page keeps trying.",
  /** The diagram can be drawn, but this app may not know everything in it. */
  savedByNewerApp: "Saved by a newer version of the app, so some of it may be missing here.",
  /** The diagram cannot be drawn at all. */
  tooNewToOpen:
    "This diagram was saved by a newer version of the app, which this page cannot read.",
  unreachable: "The server could not be reached.",
  unexpectedAnswer: "The server gave an unexpected answer.",
  /** The versions (VH-06). */
  history: "History",
  closeHistory: "Close the history",
  versionNotSharedTitle: "This version is not shared.",
  versionNotSharedText: "It may have been deleted, or its diagram is no longer shared.",
  versionNotOpenedTitle: "The version could not be opened",
  /** The embed's bar (SH-03.2). */
  embed: {
    bar: "Diagram controls",
    fullScreen: "Full screen",
    exitFullScreen: "Exit full screen",
    openInApp: "Open in DBTableSketch",
  },
  /** The page of a playground snapshot (PG-07.5). */
  snapshot: {
    bar: "Diagram snapshot",
    /** Before the date. */
    taken: "taken",
    openCopy: "Open a copy",
    copyNotOpened: "The copy could not be opened",
    missingPageTitle: "Snapshot link",
    expired: "This snapshot link has expired.",
    notFound: "This snapshot link does not open anything.",
    notFoundText: "Part of it may be missing: copy the whole link and try again.",
  },
  /** The selected table (SH-01.5). */
  table: {
    panel: "Selected table",
    close: "Close the selected table",
    detailsOf: (tableName: string) => `Details of ${tableName}`,
    group: "Group",
    comment: "Comment",
    columns: "Columns",
    indexes: "Indexes",
    checks: "Checks",
    nullable: "can be null",
    notNull: "not null",
    autoIncrement: "auto increment",
    default: (value: string) => `default ${value}`,
    check: (expression: string) => `check ${expression}`,
    keys: {
      primary: "primary key",
      foreign: "foreign key",
      unique: "unique",
      index: "indexed",
    },
  },
};
