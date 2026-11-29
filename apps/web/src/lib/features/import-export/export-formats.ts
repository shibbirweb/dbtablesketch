// The export formats (EX-11), as a registry: the File > Export submenu and the export dialog
// both list them from here, grouped by category. A new format is a new entry, never a new
// branch in the components. Labels and descriptions live in en.ts under the same ids.

export const exportFormatCategories = ["sql", "image", "code", "docs"] as const;
export type ExportFormatCategory = (typeof exportFormatCategories)[number];

/** Which options the dialog shows for a format (EX-02, EX-05, EX-07, EX-08). */
export type ExportOptionsKind =
  "sql" | "lossyImage" | "png" | "svg" | "laravelMigrations" | "adonisMigrations" | "none";

export type ExportFormat = {
  id: string;
  category: ExportFormatCategory;
  optionsKind: ExportOptionsKind;
  /** The file name's ending, after the diagram's name; `fixedFileName` replaces the whole name. */
  fileExtension: string;
  fixedFileName?: string;
  /** SQL dialects that can run DDL inside a transaction (offered as an option). */
  hasTransactionalDdl?: boolean;
  /**
   * Whether the design preview can write this format honestly from its sample data. The others
   * come with the core in Phase 1 (D14), so the dialog says so instead of faking a file.
   */
  isDownloadableInPreview: boolean;
};

export const exportFormats = [
  {
    id: "mysql",
    category: "sql",
    optionsKind: "sql",
    fileExtension: "-mysql.sql",
    isDownloadableInPreview: false,
  },
  {
    id: "mariadb",
    category: "sql",
    optionsKind: "sql",
    fileExtension: "-mariadb.sql",
    isDownloadableInPreview: false,
  },
  {
    id: "postgresql",
    category: "sql",
    optionsKind: "sql",
    fileExtension: "-postgresql.sql",
    hasTransactionalDdl: true,
    isDownloadableInPreview: false,
  },
  {
    id: "sqlServer",
    category: "sql",
    optionsKind: "sql",
    fileExtension: "-sql-server.sql",
    hasTransactionalDdl: true,
    isDownloadableInPreview: false,
  },
  {
    id: "sqlite",
    category: "sql",
    optionsKind: "sql",
    fileExtension: "-sqlite.sql",
    hasTransactionalDdl: true,
    isDownloadableInPreview: false,
  },
  {
    id: "webp",
    category: "image",
    optionsKind: "lossyImage",
    fileExtension: ".webp",
    isDownloadableInPreview: false,
  },
  {
    id: "png",
    category: "image",
    optionsKind: "png",
    fileExtension: ".png",
    isDownloadableInPreview: false,
  },
  {
    id: "jpg",
    category: "image",
    optionsKind: "lossyImage",
    fileExtension: ".jpg",
    isDownloadableInPreview: false,
  },
  {
    id: "svg",
    category: "image",
    optionsKind: "svg",
    fileExtension: ".svg",
    isDownloadableInPreview: false,
  },
  {
    id: "dbml",
    category: "code",
    optionsKind: "none",
    fileExtension: ".dbml",
    isDownloadableInPreview: false,
  },
  {
    id: "json",
    category: "code",
    optionsKind: "none",
    fileExtension: ".json",
    isDownloadableInPreview: true,
  },
  {
    id: "laravelMigrations",
    category: "code",
    optionsKind: "laravelMigrations",
    fileExtension: "-laravel-migrations.zip",
    isDownloadableInPreview: false,
  },
  {
    id: "laravelBlueprint",
    category: "code",
    optionsKind: "none",
    fileExtension: ".yaml",
    fixedFileName: "draft.yaml",
    isDownloadableInPreview: false,
  },
  {
    id: "adonisMigrations",
    category: "code",
    optionsKind: "adonisMigrations",
    fileExtension: "-adonis-migrations.zip",
    isDownloadableInPreview: false,
  },
  {
    id: "markdownForAi",
    category: "docs",
    optionsKind: "none",
    fileExtension: "-for-ai.md",
    isDownloadableInPreview: false,
  },
  {
    id: "dataDictionaryPdf",
    category: "docs",
    optionsKind: "none",
    fileExtension: "-data-dictionary.pdf",
    isDownloadableInPreview: false,
  },
] as const satisfies readonly ExportFormat[];

export type ExportFormatId = (typeof exportFormats)[number]["id"];

/** The format the dialog starts with when nothing was exported before. */
export const defaultExportFormatId: ExportFormatId = "postgresql";

export function exportFormatsIn(category: ExportFormatCategory): readonly ExportFormat[] {
  return exportFormats.filter((format) => format.category === category);
}

export function findExportFormat(formatId: string): ExportFormat | undefined {
  return exportFormats.find((format) => format.id === formatId);
}

export function isExportFormatId(formatId: unknown): formatId is ExportFormatId {
  return typeof formatId === "string" && findExportFormat(formatId) !== undefined;
}

/** `Online shop` and `.sql` give `online-shop.sql`. */
export function exportFileName(diagramName: string, format: ExportFormat): string {
  if (format.fixedFileName) {
    return format.fixedFileName;
  }
  const baseName =
    diagramName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "diagram";
  return `${baseName}${format.fileExtension}`;
}
