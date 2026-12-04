// The constants that identify a DBTableSketch diagram file (docs/plans/06-data-model.md, File
// format).

/** The value of `format` in every diagram file. */
export const formatName = "dbtablesketch";

/** The `format_version` this package reads and writes. Older files are upgraded, newer ones open read-only. */
export const currentFormatVersion = 4;

/** The extension of saved files; any extension opens, files are recognised by `format`. */
export const fileExtension = ".dbts.json";

/** The media type of saved files. */
export const fileMimeType = "application/json";
