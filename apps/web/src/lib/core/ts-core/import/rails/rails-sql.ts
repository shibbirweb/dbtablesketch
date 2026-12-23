// Text of SQL inside a Rails `schema.rb` (a type, an expression of an index, a check), read with the
// tokens SQL imports are read with.
import type { SqlFlavor } from "../sql/sql-statements";
import { splitStatements } from "../sql/sql-statements";
import { TokenReader } from "../sql/token-reader";

/** What `read` makes of the text's tokens; null when the text is not one piece of SQL. */
export function readSqlText<Read>(
  text: string,
  flavor: SqlFlavor,
  read: (reader: TokenReader) => Read | null,
): Read | null {
  const statements = splitStatements(text, flavor);
  return statements.length === 1
    ? read(new TokenReader(statements[0]!.tokens, flavor, text))
    : null;
}
