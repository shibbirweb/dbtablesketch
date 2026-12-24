// The strings of the tools pages (IM-12, TL-01). They are a file of their own because only those
// pages need them, and the start page's first load has a budget (PF-03.1): the pages load it.
const wordCaseNames = { as_written: "As written", upper: "UPPER CASE", lower: "lower case" };

export const toolsMessages = {
  title: "Tools",
  description:
    "Small pages for one job each, without opening the editor. What you paste is read in your browser.",
  metaDescription:
    "Turn SQL or DBML into a database diagram, or format SQL. The text is read in your browser and never uploaded.",
  allTools: "All tools",
  pages: {
    "sql-to-diagram": {
      title: "SQL to diagram",
      line: "Paste CREATE TABLE statements or a dump and get a diagram of the tables and their relationships.",
      metaDescription:
        "Paste SQL from MySQL, MariaDB, PostgreSQL, SQL Server or SQLite and turn it into a database diagram. The text is read in your browser.",
      textLabel: "SQL",
      placeholder: "CREATE TABLE ...",
    },
    "dbml-to-diagram": {
      title: "DBML to diagram",
      line: "Paste a schema written in DBML and get a diagram of its tables, relationships and groups.",
      metaDescription:
        "Paste a DBML schema and turn it into a database diagram for MySQL, MariaDB, PostgreSQL, SQL Server or SQLite. The text is read in your browser.",
      textLabel: "DBML",
      placeholder: "Table users {\n  id int [pk]\n}",
    },
    "sql-formatter": {
      title: "SQL formatter",
      line: "Paste SQL and get it back with clean line breaks and indentation, laid out the way you choose.",
      metaDescription:
        "Format SQL for MySQL, MariaDB, PostgreSQL, SQL Server or SQLite, with your indentation, letter case and line breaks. The SQL is formatted in your browser.",
    },
  },
  database: "Database",
  autoDetect: "Auto-detect",
  readAs: (dialectName: string) => `Read as ${dialectName}`,
  resultHeading: "What the diagram will have",
  nothingYet: "Paste or type a text to see what it holds.",
  createDiagram: "Create diagram",
  creating: "Creating...",
  notCreated: "The diagram was not created",
  /** A signed-out visitor on a server (IM-12.3). */
  needsSigningIn:
    "Creating a diagram needs signing in. Create diagram takes you there and keeps your text in this tab until you are back.",
  tooLongToKeep:
    "The text is too long to keep while you sign in. Sign in first, then paste it here again.",
  previewCreatesNothing: "This is the design preview, so no diagram is created.",
  sqlFormatter: {
    input: "SQL",
    inputPlaceholder: "SELECT ...",
    output: "Formatted SQL",
    outputPlaceholder: "The formatted SQL appears here.",
    formatting: "Formatting...",
    copy: "Copy",
    copied: "Copied",
    copyByHand:
      "The browser did not allow copying. The text is selected: copy it with your keyboard.",
    tooLarge: "This SQL is over the 10 MB limit, so it was not formatted.",
    turnIntoDiagram: "Turn this into a diagram",
    goToPlace: (line: number, column: number) => `Go to line ${line}, column ${column}`,
    optionsHeading: "Options",
    moreOptions: "More options",
    resetOptions: "Reset options",
    widthHint: "Width is the longest expression in brackets that stays on one line, in characters.",
    options: {
      indent: "Indent",
      keyword_case: "Keyword case",
      width: "Width",
      style: "Style",
      type_case: "Data type case",
      function_case: "Function case",
      identifier_case: "Identifier case",
      logical_operators: "AND and OR",
      semicolon: "Semicolon",
      blank_lines: "Blank lines between statements",
      spaces_around_operators: "Spaces around operators",
    },
    values: {
      indent: { "2": "2 spaces", "4": "4 spaces", "8": "8 spaces", tab: "Tabs" },
      style: { standard: "Standard", tabular: "Tabular (keywords in a column)" },
      keyword_case: wordCaseNames,
      type_case: wordCaseNames,
      function_case: wordCaseNames,
      identifier_case: wordCaseNames,
      logical_operators: { before: "Before the line break", after: "After the line break" },
      semicolon: { same_line: "At the end of the last line", own_line: "On a line of its own" },
    },
  },
};
