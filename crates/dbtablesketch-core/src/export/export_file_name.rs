//! Export file names (`export-file-name.ts`): the diagram's file name, made safe the way saved
//! files are, with the export format's extension in place of `.dbts.json`.

use crate::file_format::{FILE_EXTENSION, diagram_file_name};

/// The file name of an export of the diagram named `diagram_name`, ending in `extension` (such
/// as `.sql`).
pub fn export_file_name(diagram_name: &str, extension: &str) -> String {
    let file_name = diagram_file_name(diagram_name);
    let base_name = file_name
        .strip_suffix(FILE_EXTENSION)
        .expect("a diagram file name always ends in the file extension");
    format!("{base_name}{extension}")
}
