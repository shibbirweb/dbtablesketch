//! Text of SQL inside a Rails `schema.rb` (a type, an expression of an index, a check), read with
//! the tokens SQL imports are read with (`rails-sql.ts` in the TypeScript core).

use crate::import::sql::source_text::{SourceText, line_starts_of};
use crate::import::sql::token_reader::TokenReader;
use crate::import::sql::{SqlFlavor, split_statements};

/// What `read` makes of the text's tokens; `None` when the text is not one piece of SQL.
pub fn read_sql_text<Read>(
    text: &str,
    flavor: SqlFlavor,
    read: impl FnOnce(&mut TokenReader<'_, '_>) -> Option<Read>,
) -> Option<Read> {
    let statements = split_statements(text, flavor);
    let [statement] = statements.as_slice() else {
        return None;
    };
    let line_starts = line_starts_of(text);
    let source = SourceText::new(text, &line_starts);
    read(&mut TokenReader::new(&statement.tokens, flavor, source))
}
