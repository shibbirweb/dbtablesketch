// The strings only the editor and the design preview show: SQLite's types, export,
// import, shortcuts, memory and presentation. They are a file of their own because the start page loads `en.ts` whole, and its
// first load has a budget (PF-03.1); the start page must never import this file.
export const editorMessages = {
  // Params of the default column type that only some types take (DM-05.4, DB-15.2)
  settingsTypeParams: {
    lengthOrWord: (words: string) => `The length must be a whole number of 1 or more, or ${words}.`,
    precisionFromZero: "The precision must be a whole number of 0 or more.",
  },
  // Diagram settings: where code mode writes relationships (CM-13)
  codeRelationships: {
    label: "Relationships in code",
    hint: "In the column, a relationship with a name, a color, a note, an action, more than one column or a comment of its own stays a Ref line.",
    choices: {
      separate: { name: "Separate", example: "Ref: posts.user_id > users.id" },
      in_column: { name: "In the column", example: "user_id bigint [ref: > users.id]" },
    },
  },
  // SQLite takes any type name and gives it an affinity (DB-10.3)
  sqliteTypes: {
    affinityOf: (typeText: string, affinity: string) => `${typeText}: ${affinity} affinity`,
    anyTypeName: (affinity: string) =>
      `SQLite takes any type name; this one has ${affinity} affinity`,
  },
  // The docs view from the editor (DC-07, CO-16)
  docs: {
    open: "Docs",
    hint: "Read the diagram's docs: every table with its columns and comments",
    viewTable: "View docs",
    copyColumnLink: "Copy link to column",
  },
  presentation: {
    present: "Present",
    presentHint: "Show the canvas alone, with drawing tools. Escape stops.",
    tools: "Presentation tools",
    toolGroup: "Tool",
    toolNames: {
      pan: "Pan",
      pen: "Pen",
      highlighter: "Highlighter",
      laser: "Laser pointer",
      arrow: "Arrow",
      box: "Box",
      text: "Text",
      eraser: "Eraser",
    },
    colorGroup: "Color",
    colorNames: { red: "Red", blue: "Blue", green: "Green", amber: "Amber", ink: "Ink" },
    sizeGroup: "Size",
    sizeNames: { thin: "Thin", medium: "Medium", thick: "Thick" },
    textSizeNames: { thin: "Small text", medium: "Medium text", thick: "Large text" },
    textField: "Text to show on the canvas. Enter finishes, Shift+Enter adds a line.",
    undo: "Undo drawing",
    clearAll: "Clear all drawings",
    stop: "Stop presenting",
    stopHint: "Stop presenting (Escape)",
    fullScreen: "Full screen",
    exitFullScreen: "Exit full screen",
  },
  shortcutsSheet: {
    title: "Keyboard shortcuts",
    description: "Canvas keys work when you are not typing in a field.",
    or: "or",
    sections: [
      {
        title: "Canvas",
        shortcuts: [
          ["=", "Zoom in"],
          ["-", "Zoom out"],
          ["Mod+0", "Zoom to 100%"],
          ["Shift+1", "Fit the diagram in view"],
          ["Shift+2", "Zoom to the selection"],
          ["F", "Focus on the selection"],
          ["Space", "Hold and drag to pan"],
          ["H or V", "Hand or select tool"],
          ["Alt+M", "Show or hide the minimap"],
          ["F11", "Fullscreen"],
          ["F6", "Move between the bars, panels and canvas (Shift+F6 back)"],
        ],
      },
      {
        title: "Selection",
        shortcuts: [
          ["Shift", "Click to add or remove a table"],
          ["Shift", "Drag on empty canvas to draw a lasso"],
          ["Mod+A", "Select every table"],
          ["Escape", "Clear the selection"],
          ["←", "Move the selection (Shift moves further)"],
          ["Alt+→", "Widen the selected table (Alt+← narrows, Alt+Shift+→ fits)"],
        ],
      },
      {
        title: "Editing",
        shortcuts: [
          ["T", "Add a table"],
          ["N", "Add a note"],
          ["Mod+G", "Group the selected tables"],
          ["Mod+C", "Copy"],
          ["Mod+X", "Cut"],
          ["Mod+V", "Paste"],
          ["Mod+D", "Duplicate"],
          ["Delete or Backspace", "Delete the selection"],
          ["Mod+Z", "Undo"],
          ["Mod+Shift+Z or Mod+Y", "Redo"],
          ["F2", "Rename the selected table or group"],
        ],
      },
      {
        title: "Tables list",
        shortcuts: [
          ["Mod+F", "Search tables"],
          ["Mod+Enter", "Add a column"],
          ["Mod+'", "Add an index"],
          ["Alt+↑", "Move a column or group up (Alt+↓ down)"],
          ["Mod+Shift+\\", "Show or hide the left panel"],
        ],
      },
      {
        title: "Code editor",
        shortcuts: [
          ["Ctrl+Space", "Suggest what fits here"],
          ["Mod+F", "Find and replace"],
          ["Mod+/", "Comment the selected lines or not"],
          ["Shift+Alt+F", "Format the code"],
          ["Mod+Z", "Undo what you typed"],
          ["Escape", "Leave the code editor"],
        ],
      },
      {
        title: "Presentation",
        shortcuts: [
          ["Escape", "Stop presenting"],
          ["Mod+Z", "Undo a drawing"],
          ["Enter", "Finish a text (Shift+Enter adds a line)"],
        ],
      },
      {
        title: "File and help",
        shortcuts: [
          ["Mod+K", "Command palette"],
          ["Mod+Alt+N", "New diagram"],
          ["Mod+O", "Open a file"],
          ["Mod+I", "Import"],
          ["Mod+E", "Export"],
          ["Mod+S", "Save"],
          ["Mod+Shift+S", "Save as"],
          ["Mod+,", "Diagram settings"],
          ["Mod+/", "Keyboard shortcuts"],
        ],
      },
    ] as { title: string; shortcuts: [string, string][] }[],
  },
  // The memory and performance panel (PF-02, D12)
  memory: {
    summary: (coreMemory: string | null, framesPerSecond: number | null) =>
      `Core ${coreMemory ?? "n/a"}, ${framesPerSecond === null ? "fps n/a" : `${framesPerSecond} fps`}`,
    summaryLabel: "Memory and performance: show every metric",
    title: "Memory and performance",
    notAvailable: "not available in this browser",
    coreMemory: "Core memory",
    jsHeap: "JS heap",
    deviceMemory: "Device memory",
    storage: "Storage",
    frameRate: "Frame rate",
    tables: "Tables",
    columns: "Columns",
    relationships: "Relationships",
    renderedObjects: "Rendered objects",
    usedOf: (used: string, limit: string) => `${used} of ${limit}`,
    gigabytes: (count: number) => `${count} GB`,
    framesPerSecond: (count: number) => `${count} fps`,
    warning:
      "The browser is close to its memory or storage limit. A simpler view or saving to a file helps.",
    saveToFile: "Save to file",
    simplerView: "Names only",
  },
  // Export (EX-01, EX-11)
  exportDialog: {
    title: "Export",
    description: "Pick what to export, then the format and its options.",
    scopeStep: "1. What to export",
    formatStep: "2. Format",
    optionsStep: "3. Options",
    scopes: { diagram: "Whole diagram", selection: "Selected tables", group: "A group" },
    tableCount: (count: number) => `${count} ${count === 1 ? "table" : "tables"}`,
    groupCount: (count: number) => `${count} ${count === 1 ? "group" : "groups"} to pick from`,
    noSelection: "select a table first",
    noGroups: "no groups yet",
    groupPicker: "Group to export",
    emptyScope: "Nothing to export: this scope has no tables.",
    categories: { sql: "SQL", image: "Image", code: "Code", docs: "Docs" },
    formats: {
      mysql: "MySQL",
      mariadb: "MariaDB",
      postgresql: "PostgreSQL",
      sqlServer: "SQL Server",
      sqlite: "SQLite",
      webp: "WebP",
      png: "PNG",
      jpg: "JPG",
      svg: "SVG",
      dbml: "DBML",
      json: "JSON",
      laravelMigrations: "Laravel migrations",
      laravelBlueprint: "Laravel Blueprint",
      adonisMigrations: "AdonisJS migrations",
      markdownForAi: "Markdown for AI",
      dataDictionaryPdf: "Data dictionary (PDF)",
    },
    formatDescriptions: {
      mysql: "CREATE TABLE statements for MySQL, with foreign keys as ALTER TABLE at the end.",
      mariadb: "CREATE TABLE statements for MariaDB, with foreign keys as ALTER TABLE at the end.",
      postgresql:
        "CREATE TABLE statements for PostgreSQL, with foreign keys as ALTER TABLE at the end.",
      sqlServer:
        "CREATE TABLE statements for SQL Server, with foreign keys as ALTER TABLE at the end.",
      sqlite: "CREATE TABLE statements for SQLite, with foreign keys inside each table.",
      webp: "A small, sharp image for docs and chats.",
      png: "A lossless image, with a transparent background if you like.",
      jpg: "An image that opens anywhere.",
      svg: "A vector image that stays sharp at any size, with text kept as text.",
      dbml: "The schema as DBML, the same text as the code view.",
      json: "Everything in the diagram, to open again later.",
      laravelMigrations: "A zip with one migration class per table.",
      laravelBlueprint: "A draft.yaml file for Laravel Blueprint.",
      adonisMigrations: "A zip with one Lucid migration per table.",
      markdownForAi: "The schema as Markdown, ready to paste into an AI assistant.",
      dataDictionaryPdf: "Every table and column with its type and comment, as a PDF.",
    },
    includeDropStatements: "Start each table with DROP TABLE IF EXISTS",
    includeComments: "Include table and column comments",
    wrapInTransaction: "Wrap everything in one transaction",
    quality: "Quality",
    qualities: { standard: "Standard (fast)", high: "High quality" },
    scale: "Scale",
    scales: { standard: "Standard (1.25x)", large: "Large (2x)" },
    style: "Style",
    styles: { onlineDocs: "Online docs", print: "Print" },
    styleHints: {
      onlineDocs: "The canvas look, in the current theme",
      print: "Clean white, no grid or shadows",
    },
    background: "Background",
    backgrounds: { style: "From the style", transparent: "Transparent", white: "White" },
    imageSize: (width: number, height: number) =>
      `About ${width.toLocaleString("en")} by ${height.toLocaleString("en")} px`,
    imageTooLarge:
      "Too large: images are limited to 25 megapixels and 16,384 px per edge. Pick a smaller scale or scope.",
    imageTooLargeToWrite: "The image is too large. Pick a smaller scale or scope.",
    imageFormatNotSupported: (formatLabel: string) =>
      `This browser cannot write ${formatLabel} images. Pick PNG or JPG.`,
    laravelNote: "Foreign key checks are turned off while the migrations run, and on again after.",
    adonisVersion: "AdonisJS version",
    adonisVersions: { v7: "AdonisJS 7", v6: "AdonisJS 6" },
    noOptions: "This format has no options.",
    fileName: "File",
    comesWithEditor: (formatLabel: string) =>
      `${formatLabel} export comes with the editor; this design preview cannot write it yet.`,
    jsonPreviewNote:
      "The preview writes the sample's tables, relationships, groups and notes as plain JSON. The .dbts.json file format comes with the editor.",
    editorNote: "The file is written from the diagram as it is now.",
    otherDialect: (formatLabel: string, dialectName: string) =>
      `This diagram is ${dialectName}. Switch its dialect to export ${formatLabel}.`,
    notInEditorYet: (formatLabel: string) => `${formatLabel} export is not available yet.`,
    download: "Download",
    preparingFile: "Preparing the file…",
    cancel: "Cancel",
    downloaded: (fileName: string) => `Downloaded ${fileName}`,
  },
  importDialog: {
    title: "Import",
    description:
      "Bring in SQL, DBML, a Rails schema.rb or a diagram file. Nothing changes until Import.",
    steps: "Steps",
    stepNames: { source: "Source", options: "Options", review: "Review" },
    stepAnnouncement: (stepNumber: number, stepTotal: number, stepName: string) =>
      `Step ${stepNumber} of ${stepTotal}: ${stepName}`,
    next: "Next",
    back: "Back",
    formatHeading: "Format",
    contentsHeading: "What will be imported",
    conflictsHeading: "Name clashes",
    log: "Import log",
    paste: "Paste text",
    pasteDetail: "SQL, DBML, schema.rb or .dbts.json",
    upload: "Upload a file",
    uploadDetail: ".sql, .dbml, .rb or .json",
    pasteLabel: "SQL, DBML, schema.rb or diagram file",
    pastePlaceholder: "CREATE TABLE ...",
    reading: "Reading...",
    chooseFile: "Choose file",
    noFileChosen: "No file chosen",
    github: {
      name: "GitHub",
      detail: "A public repository or a file in one",
      addressLabel: "Repository or file address",
      addressPlaceholder: "https://github.com/owner/repository",
      addressHint:
        "In a repository, the schema file of Rails or Laravel is looked for. Your browser asks GitHub for it, without signing in.",
      fetching: "Asking GitHub...",
      filesFound: (fileCount: number) => `${fileCount} schema files found. Pick one.`,
      schemaFiles: {
        "db/schema.rb": "Rails",
        "db/structure.sql": "Rails, SQL",
        "database/schema/mysql-schema.sql": "Laravel, MySQL",
        "database/schema/pgsql-schema.sql": "Laravel, PostgreSQL",
      },
      /** Where a fetched file came from, on Options and Review (IM-16.4). */
      fetchedFrom: (repositoryName: string, branch: string | null, path: string) =>
        `${repositoryName}, ${branch === null ? "default branch" : `branch ${branch}`}: ${path}`,
      fetchedFromBranchAndPath: (repositoryName: string, branchAndPath: string) =>
        `${repositoryName}, branch and path ${branchAndPath}`,
      unknownAddress: "Enter a GitHub repository or file address",
      problems: {
        file_not_found:
          "GitHub has no such file. Check the address; a private repository cannot be read either.",
        schema_not_found:
          "No schema file was found: db/schema.rb, db/structure.sql, database/schema/mysql-schema.sql or database/schema/pgsql-schema.sql. Enter the address of the file itself, or check the repository: a missing or private one cannot be read.",
        refused:
          "GitHub refused the request, or has had too many from your network. Try again in a few minutes.",
        unavailable: "GitHub answered with an error. Try again in a few minutes.",
        unreachable: "GitHub could not be reached. Check your network connection and try again.",
        too_large: "The file is over the 10 MB import limit",
        too_slow: "GitHub took too long to send the file. Try again, or download it and upload it.",
      },
    },
    schemaHelp: {
      title: "How to get your schema",
      copy: "Copy",
      copied: "Copied",
      copyByHand: "The browser did not allow copying. The command is selected: copy it by hand.",
      sources: {
        mysqldump: { name: "mysqldump", detail: "Prints every table without its rows." },
        "mariadb-dump": { name: "mariadb-dump", detail: "Prints every table without its rows." },
        "show-create-table": {
          name: "SHOW CREATE TABLE",
          detail: "Run it for each table and end each statement you paste with a semicolon.",
        },
        "pg-dump": { name: "pg_dump", detail: "Prints every table without its rows." },
        "sqlserver-generate-scripts": {
          name: "SQL Server Management Studio",
          detail:
            "Right-click the database, choose Tasks > Generate Scripts, and under Advanced set Types of data to script to Schema only.",
        },
        "sqlite-schema": { name: "sqlite3", detail: "Prints the statements that made the file." },
        "laravel-schema-dump": {
          name: "Laravel",
          detail: "Writes an SQL file in database/schema.",
        },
        "prisma-migrate-diff": {
          name: "Prisma",
          detail:
            "For Prisma 7, with datasource.url set in prisma.config.ts: without it the command prints nothing. Any address will do, since it connects to none. In Prisma 6 and older, write npx prisma and --to-schema-datamodel.",
        },
        "rails-schema-dump": {
          name: "Rails",
          detail: "Writes db/schema.rb, or db/structure.sql with schema_format = :sql.",
        },
      },
    },
    dropToImport: "Drop the file to import it",
    readOnlyDiagram: "This diagram is read-only, so nothing can be imported into it.",
    format: "Format",
    formats: { dbtablesketch: "Diagram file", sql: "SQL", dbml: "DBML", rails: "Rails schema.rb" },
    dialect: "SQL dialect",
    database: "Database",
    dialects: {
      mysql: "MySQL",
      mariadb: "MariaDB",
      postgresql: "PostgreSQL",
      sqlite: "SQLite",
      sqlserver: "SQL Server",
    },
    counts: (stats: {
      tables: number;
      columns: number;
      relationships: number;
      indexes: number;
      groups: number;
      notes: number;
    }) => {
      const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
      return [
        plural(stats.tables, "table"),
        plural(stats.columns, "column"),
        plural(stats.relationships, "relationship"),
        `${stats.indexes} ${stats.indexes === 1 ? "index" : "indexes"}`,
        ...(stats.groups > 0 ? [plural(stats.groups, "group")] : []),
        ...(stats.notes > 0 ? [plural(stats.notes, "note")] : []),
      ].join(", ");
    },
    nothingToImport: "Nothing to import: no tables, groups or notes were found.",
    noLog: "No warnings and no skipped statements.",
    line: (line: number) => `Line ${line}`,
    skipped: "Skipped: ",
    existingTables: (names: string[]) => `These tables already exist: ${names.join(", ")}`,
    existingGroups: (names: string[]) => `These groups already exist: ${names.join(", ")}`,
    existingEnums: (names: string[]) => `These enums already exist: ${names.join(", ")}`,
    keepBoth: "Keep both",
    keepBothDetail: "Imported tables get a new name",
    keepBothObjectsDetail: "Imported objects get a new name",
    override: "Override existing",
    overrideDetail: "Existing tables are replaced",
    overrideObjectsDetail: "Existing objects are replaced",
    cancel: "Cancel",
    import: "Import",
    imported: (tableCount: number) =>
      `Imported ${tableCount} ${tableCount === 1 ? "table" : "tables"}`,
  },
  /** Moving a playground diagram to an account (PG-03); save-to-account-messages.ts has the rest. */
  saveToAccount: {
    save: "Save to account",
    saving: "Saving to your account...",
    hint: "Keep this diagram on the server, in your account",
    notSaved: "Not saved to your account",
    recoverFirst: "Restore or discard the unsaved changes from your last visit first.",
  },
  /** The right panel's History tab (NV-04, VH-02). */
  /** What a screen reader calls an object compare mode marks (VH-05.2): "Table users, changed". */
  withChange: (label: string, change?: "added" | "changed" | "removed") =>
    change ? `${label}, ${change}` : label,
  versionHistory: {
    noVersions: "No versions yet.",
    loading: "Loading versions...",
    versions: "Versions",
    versionRow: (versionName: string, taggedTime: string) => `${versionName}, tagged ${taggedTime}`,
    versionActions: (versionName: string) => `Actions for version ${versionName}`,
    openPreview: "Open preview",
    restore: "Restore",
    deleteVersion: "Delete version",
    cancel: "Cancel",
    tagVersion: "Tag a version",
    tagDescription: "A named copy of the diagram as it is now, kept until you delete it.",
    name: "Name",
    note: "Note (optional)",
    nameTooLong: (limit: number) => `The name can have at most ${limit} characters.`,
    noteTooLong: (limit: number) => `The note can have at most ${limit} characters.`,
    tag: "Tag",
    tagging: "Tagging...",
    /** Why nothing was tagged (VH-01.2). */
    saveFirst: "The diagram is not saved yet. A version is a copy of the saved diagram.",
    fileChanged: (fileName: string) =>
      `${fileName} changed on disk, so the diagram was not saved. Choose what to keep, then try again.`,
    notLoaded: "Version history could not be loaded. Check the connection and try again.",
    storageProblems: {
      full: "Browser storage is full. Free some space, for example by deleting versions or diagrams you no longer need, and try again.",
      blocked:
        "This browser does not let DBTableSketch store anything (private windows and some privacy settings block it), so it cannot keep versions.",
      not_found: "This diagram is not saved here any more. It may have been deleted.",
      offline: "Could not reach the server. Try again when the connection is back.",
      failed: "Version history did not work this time. Try again.",
    },
    tagged: (versionName: string) => `Tagged "${versionName}"`,
    deleteTitle: (versionName: string) => `Delete version "${versionName}"?`,
    deleteDescription:
      "The version is removed for good. The diagram and its other versions stay as they are.",
    deleted: (versionName: string) => `Deleted version "${versionName}"`,
    restoreTitle: (versionName: string) => `Restore ${versionName}?`,
    restoreDescription: "The diagram is replaced by this version.",
    tagCurrentFirst: "Tag the current diagram first",
    beforeRestoring: (versionName: string) => `Before restoring ${versionName}`,
    /** The undo step's name. */
    restoreStep: "Restore version",
    restored: (versionName: string) => `Restored "${versionName}"`,
    versionGone: "This version is no longer there. It may have been deleted.",
    /** A version's own page (VH-03). */
    versionBar: "Version",
    versionTitle: (versionName: string, taggedTime: string) =>
      `Version ${versionName}, tagged ${taggedTime}`,
    newerVersion: "This version was tagged by a newer app.",
    versionNotFoundTitle: "This version is not in this browser",
    versionNotFoundText:
      "It may have been deleted, tagged in another browser, or the link may be wrong.",
    versionNotFoundOnServerTitle: "This version is not on this server",
    versionNotFoundOnServerText: "It may have been deleted, or the link may be wrong.",
    versionNotOpenedTitle: "The version could not be opened",
    compareWithCurrent: "Compare with current",
    /** Compare mode (VH-05). */
    compare: {
      bar: "Compare versions",
      title: (baseName: string, otherName: string) => `${baseName} compared with ${otherName}`,
      currentDiagram: "the current diagram",
      loading: "Comparing...",
      failed: "The versions could not be compared.",
      /** Why compare mode closed by itself (VH-05.4). */
      closedByReopening: "The comparison was closed, because the diagram was opened again.",
      closedByTakeOver:
        "The comparison was closed, because the diagram is now edited in another tab.",
      noDifference: "No differences",
      counts: {
        added: (count: number) => `${count} added`,
        changed: (count: number) => `${count} changed`,
        removed: (count: number) => `${count} removed`,
      },
      previous: "Previous change",
      next: "Next change",
      previousShort: "Previous",
      nextShort: "Next",
      exit: "Exit compare",
      position: (position: number, changeCount: number) => `${position} of ${changeCount}`,
      /** What a step says: "Column email_address in users, changed". */
      change: (objectText: string, change: "added" | "changed" | "removed") =>
        `${objectText}, ${change}`,
      objects: {
        enum: (objectName: string) => `Enum ${objectName}`,
        table: (objectName: string) => `Table ${objectName}`,
        column: (objectName: string, tableName: string) => `Column ${objectName} in ${tableName}`,
        index: (objectName: string, tableName: string) => `Index ${objectName} in ${tableName}`,
        check: (objectName: string, tableName: string) => `Check ${objectName} in ${tableName}`,
        relationship: (objectName: string) => `Relationship ${objectName}`,
        group: (objectName: string) => `Group ${objectName}`,
        note: (objectName: string) => `Note ${objectName}`,
      },
      ends: (from: string, to: string) => `${from} to ${to}`,
      unnamed: "without a name",
      emptyNote: "without text",
    },
    /** What the design preview starts with. */
    previewVersions: {
      draft: { name: "First draft", note: "" },
      reviewed: {
        name: "Reviewed with the team",
        note: "Groups and notes added after the review, before the first release.",
      },
    },
  },
};
