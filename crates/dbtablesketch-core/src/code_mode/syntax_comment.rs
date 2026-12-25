//! The comment at the top of the code that shows how DBML is written (CM-14). It is part of the
//! text the editor gets while the diagram was never edited as code, and of nothing else: exports and
//! links of such a diagram have the writer's text alone. The first edit makes it the person's own,
//! like every other comment.

use crate::dbml::write_dbml_as;
use crate::model::Diagram;

/// The comment. Without its comment signs it is DBML that reads without an error (CM-14.2).
pub(super) const SYNTAX_COMMENT: &str = "\
// Table teachers { // The syntax by example: a table and its columns
//   id int [pk, increment]
//   email varchar(255) [not null, unique]
//   subject school_subject [default: 'music'] // An enum as the type
//   joined_at timestamp [default: `now()`, note: 'First day']
//   Note: 'Everyone who gives lessons'
// }
//
// Enum school_subject {
//   music
//   history
// }
//
// Table lessons {
//   id int [pk]
//   teacher_id int [ref: > teachers.id] // A relationship in its column
//   substitute_id int
//   title text
//   indexes {
//     (teacher_id, title) [unique]
//   }
// }
//
// Ref: lessons.substitute_id > teachers.id // Or on its own: > many to one, - one to one, <> many to many
//
// TableGroup school { // Tables that belong together
//   teachers
//   lessons
// }
";

/// The code of a diagram that keeps no text of its own, as an editor shows it.
pub(super) fn shown_text(diagram: &Diagram) -> String {
    let written = write_dbml_as(&diagram.schema, diagram.settings.code_relationships);
    // The blank line keeps the comment apart from the first block, whose comments go with it.
    [SYNTAX_COMMENT, &written].join("\n")
}
