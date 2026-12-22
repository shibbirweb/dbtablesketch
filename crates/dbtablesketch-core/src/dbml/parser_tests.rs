use std::fmt::Write;
use std::path::Path;

use super::parser::{ProblemKind, parse};
use super::syntax_kind::SyntaxKind::{self, *};
use super::syntax_tests::fixture_texts;
use super::syntax_tree::SyntaxNode;

/// The fixtures that a grammar cannot or should not read whole, with the lines that have a
/// problem.
const FIXTURES_WITH_PROBLEMS: &[(&str, &[usize])] = &[
    // Broken on purpose.
    ("invalid-missing-brace.dbml", &[1]),
    ("invalid-three-broken-blocks.dbml", &[2, 13, 23]),
    ("invalid-unclosed-string.dbml", &[3]),
    ("invalid-stray-character.dbml", &[3]),
    // Lexer input without any block: one stretch of unknown text.
    ("escape-sequences.dbml", &[1]),
    ("names-starting-with-digits.dbml", &[1]),
    ("numbers-windows.dbml", &[1]),
    // The same, and three strings in it have no end.
    ("strings-closed-and-unclosed-windows.dbml", &[1, 9, 11, 16]),
    // `(id*2)` in an index: an expression without its backticks.
    ("trailing-comments-windows.dbml", &[13, 14, 15]),
    // `id name` as an index, which was never documented.
    ("undocumented-syntax.dbml", &[29]),
];

/// The problems of `source` as their kind, line and text.
fn problems(source: &str) -> Vec<(ProblemKind, usize, &str)> {
    parse(source)
        .problems
        .iter()
        .map(|problem| {
            let start = usize::from(problem.range.start());
            let end = usize::from(problem.range.end());
            let line = source[..start].matches('\n').count() + 1;
            (problem.kind, line, &source[start..end])
        })
        .collect()
}

/// The first name directly in `node`.
fn name_of(node: &SyntaxNode) -> String {
    node.children()
        .find(|child| child.kind() == Name)
        .map(|name| name.text().to_string())
        .unwrap_or_default()
}

/// The blocks of `source`, each with the names of its lines: `Table users: id, email`.
fn blocks(source: &str) -> Vec<String> {
    parse(source)
        .tree
        .children()
        .filter(|block| block.kind() != Error)
        .map(|block| {
            let line_names: Vec<String> = block
                .children()
                .filter(|child| child.kind() == Body)
                .flat_map(|body| body.children())
                .map(|line| name_of(&line))
                .filter(|name| !name.is_empty())
                .collect();
            let heading = format!("{:?} {}", block.kind(), name_of(&block));
            format!("{}: {}", heading.trim_end(), line_names.join(", "))
        })
        .collect()
}

/// The tree of `source` without spaces and comments: a node per line, indented by its depth,
/// with its tokens after it when it has nothing else and on lines of their own otherwise.
fn outline(source: &str) -> String {
    outline_of(source, &[Whitespace, Newline, LineComment, BlockComment])
}

/// `outline` with the comments in it.
fn outline_with_comments(source: &str) -> String {
    outline_of(source, &[Whitespace, Newline])
}

fn outline_of(source: &str, hidden_kinds: &[SyntaxKind]) -> String {
    let mut outline = String::from("\n");
    write_outline(&parse(source).tree, 0, hidden_kinds, &mut outline);
    outline
}

fn write_outline(node: &SyntaxNode, depth: usize, hidden_kinds: &[SyntaxKind], text: &mut String) {
    let has_nodes = node.children().next().is_some();
    let _ = write!(text, "{:indent$}{:?}", "", node.kind(), indent = depth * 2);
    if has_nodes {
        text.push('\n');
    }
    for element in node.children_with_tokens() {
        match element {
            rowan::NodeOrToken::Node(child) => {
                write_outline(&child, depth + 1, hidden_kinds, text);
            }
            rowan::NodeOrToken::Token(token) if hidden_kinds.contains(&token.kind()) => {}
            rowan::NodeOrToken::Token(token) if has_nodes => {
                let _ = writeln!(
                    text,
                    "{:indent$}{}",
                    "",
                    token.text(),
                    indent = depth * 2 + 2
                );
            }
            rowan::NodeOrToken::Token(token) => {
                let _ = write!(text, " {}", token.text());
            }
        }
    }
    if !has_nodes {
        text.push('\n');
    }
}

#[test]
fn every_valid_fixture_parses_without_a_problem() {
    let mut checked_exceptions = 0;
    for (path, text) in fixture_texts() {
        let exception = FIXTURES_WITH_PROBLEMS
            .iter()
            .find(|(file_name, _)| Path::new(&path).ends_with(file_name));
        let problem_lines: Vec<usize> = problems(&text).iter().map(|problem| problem.1).collect();
        if let Some((_, expected_lines)) = exception {
            assert_eq!(problem_lines, *expected_lines, "{path}");
            checked_exceptions += 1;
            continue;
        }
        assert_eq!(problems(&text), [], "{path}");
        let has_error_node = parse(&text)
            .tree
            .descendants()
            .any(|node| node.kind() == Error);
        assert!(!has_error_node, "{path}");
    }
    assert_eq!(checked_exceptions, FIXTURES_WITH_PROBLEMS.len());
}

#[test]
fn a_project_has_a_name_properties_and_a_note() {
    assert_eq!(
        outline("Project shop {\n  database_type: 'MySQL'\n  Note: 'All of it'\n}"),
        r##"
Root
  Project
    Project
    Name shop
    Body
      {
      Property
        Name database_type
        :
        Value 'MySQL'
      Note
        Note
        :
        Value 'All of it'
      }
"##
    );
}

#[test]
fn a_table_has_a_dotted_name_an_alias_settings_and_columns() {
    assert_eq!(
        outline(
            "Table sales.\"order lines\" as l [headercolor: #fff] {\n  id int [pk, not null]\n  \"unit price\" decimal(12, 2) [default: -1.5]\n}"
        ),
        r##"
Root
  Table
    Table
    Name sales . "order lines"
    Alias
      as
      Name l
    Settings
      [
      Setting
        SettingName headercolor
        :
        Value #fff
      ]
    Body
      {
      Column
        Name id
        ColumnType
          Name int
        Settings
          [
          Setting
            SettingName pk
          ,
          Setting
            SettingName not null
          ]
      Column
        Name "unit price"
        ColumnType
          Name decimal
          TypeArguments ( 12 , 2 )
        Settings
          [
          Setting
            SettingName default
            :
            Value - 1.5
          ]
      }
"##
    );
}

#[test]
fn a_column_type_has_a_schema_arguments_and_array_suffixes() {
    assert_eq!(
        outline(
            "Table t {\n  a sales.status\n  b enum('s', 'it''s') [unique]\n  c text[][3] [null]\n  d int (+-1)\n}"
        ),
        r##"
Root
  Table
    Table
    Name t
    Body
      {
      Column
        Name a
        ColumnType
          Name sales . status
      Column
        Name b
        ColumnType
          Name enum
          TypeArguments ( 's' , 'it' 's' )
        Settings
          [
          Setting
            SettingName unique
          ]
      Column
        Name c
        ColumnType
          Name text
          ArraySuffix [ ]
          ArraySuffix [ 3 ]
        Settings
          [
          Setting
            SettingName null
          ]
      Column
        Name d
        ColumnType
          Name int
          TypeArguments ( + - 1 )
      }
"##
    );
}

#[test]
fn setting_values_take_every_form() {
    assert_eq!(
        outline(
            "Table t {\n  a int [default: `now()`, default: --1, default: \"x\", default: set null, default: s.new, shiny, ref: ?>? s.t.id]\n}"
        ),
        r##"
Root
  Table
    Table
    Name t
    Body
      {
      Column
        Name a
        ColumnType
          Name int
        Settings
          [
          Setting
            SettingName default
            :
            Value `now()`
          ,
          Setting
            SettingName default
            :
            Value - - 1
          ,
          Setting
            SettingName default
            :
            Value "x"
          ,
          Setting
            SettingName default
            :
            Value set null
          ,
          Setting
            SettingName default
            :
            Value
              Name s . new
          ,
          Setting
            SettingName shiny
          ,
          Setting
            SettingName ref
            :
            Value
              RelationshipOperator ? > ?
              Endpoint
                Name s . t . id
          ]
      }
"##
    );
}

#[test]
fn indexes_and_checks_have_parts_and_settings() {
    assert_eq!(
        outline(
            "Table t {\n  indexes {\n    a [pk]\n    (a [desc], `lower(b)`) [unique, name: 'x']\n  }\n  checks {\n    `a > 0` [name: 'positive']\n  }\n}"
        ),
        r##"
Root
  Table
    Table
    Name t
    Body
      {
      IndexesBlock
        indexes
        Body
          {
          Index
            IndexPart
              Name a
            Settings
              [
              Setting
                SettingName pk
              ]
          Index
            (
            IndexPart
              Name a
              Settings
                [
                Setting
                  SettingName desc
                ]
            ,
            IndexPart `lower(b)`
            )
            Settings
              [
              Setting
                SettingName unique
              ,
              Setting
                SettingName name
                :
                Value 'x'
              ]
          }
      ChecksBlock
        checks
        Body
          {
          Check
            `a > 0`
            Settings
              [
              Setting
                SettingName name
                :
                Value 'positive'
              ]
          }
      }
"##
    );
}

#[test]
fn notes_and_properties_and_partials_stand_between_columns() {
    assert_eq!(
        outline(
            "Table t {\n  Note {\n    'text'\n  }\n  ~stamps\n  note: 'again'\n  owner: 'data'\n  note text\n}"
        ),
        r##"
Root
  Table
    Table
    Name t
    Body
      {
      Note
        Note
        Body
          {
          Value 'text'
          }
      PartialInjection
        ~
        Name stamps
      Note
        note
        :
        Value 'again'
      Property
        Name owner
        :
        Value 'data'
      Column
        Name note
        ColumnType
          Name text
      }
"##
    );
}

#[test]
fn records_have_columns_and_rows_with_gaps() {
    assert_eq!(
        outline(
            "Records s.t(id, name) {\n  1, , 'a'\n  -2, null, s.new\n}\nTable t {\n  records (id) {\n    , true\n  }\n}"
        ),
        r##"
Root
  Records
    Records
    Name s . t
    RecordColumns
      (
      Name id
      ,
      Name name
      )
    Body
      {
      RecordRow
        Value 1
        ,
        ,
        Value 'a'
      RecordRow
        Value - 2
        ,
        Value null
        ,
        Value
          Name s . new
      }
  Table
    Table
    Name t
    Body
      {
      Records
        records
        RecordColumns
          (
          Name id
          )
        Body
          {
          RecordRow
            ,
            Value true
          }
      }
"##
    );
}

#[test]
fn an_enum_has_values_with_notes() {
    assert_eq!(
        outline("Enum s.status {\n  new\n  \"on hold\" [note: 'waits']\n}"),
        r##"
Root
  Enum
    Enum
    Name s . status
    Body
      {
      EnumValue
        Name new
      EnumValue
        Name "on hold"
        Settings
          [
          Setting
            SettingName note
            :
            Value 'waits'
          ]
      }
"##
    );
}

#[test]
fn relationships_have_a_short_and_a_long_form() {
    assert_eq!(
        outline(
            "Ref: a.b_id > b.id [delete: set null]\nRef \"my link\" [color: #fff] {\n  s.a.(x, y) <> b.(x, y)\n}"
        ),
        r##"
Root
  Relationship
    Ref
    :
    RelationshipLine
      Endpoint
        Name a . b_id
      RelationshipOperator >
      Endpoint
        Name b . id
      Settings
        [
        Setting
          SettingName delete
          :
          Value set null
        ]
  Relationship
    Ref
    Name "my link"
    Settings
      [
      Setting
        SettingName color
        :
        Value #fff
      ]
    Body
      {
      RelationshipLine
        Endpoint
          Name s . a
          .
          (
          Name x
          ,
          Name y
          )
        RelationshipOperator <>
        Endpoint
          Name b
          .
          (
          Name x
          ,
          Name y
          )
      }
"##
    );
}

#[test]
fn a_table_group_has_members_a_note_and_settings() {
    assert_eq!(
        outline("TableGroup shop [color: #fff] {\n  sales.orders\n  users\n  Note: 'text'\n}"),
        r##"
Root
  TableGroup
    TableGroup
    Name shop
    Settings
      [
      Setting
        SettingName color
        :
        Value #fff
      ]
    Body
      {
      GroupMember
        Name sales . orders
      GroupMember
        Name users
      Note
        Note
        :
        Value 'text'
      }
"##
    );
}

#[test]
fn a_sticky_note_has_a_name_and_a_text() {
    assert_eq!(
        outline("Note reminder [color: #fff] {\n  '''two\nlines'''\n}"),
        r##"
Root
  StickyNote
    Note
    Name reminder
    Settings
      [
      Setting
        SettingName color
        :
        Value #fff
      ]
    Body
      {
      Value '''two
lines'''
      }
"##
    );
}

#[test]
fn later_constructs_are_kept_as_their_tokens() {
    assert_eq!(
        outline("use { table a } from './x'\nDep: a -> b [note: 'n']\nTable t [dep: <- u] {\n}"),
        r##"
Root
  LaterBlock use { table a } from './x'
  LaterBlock
    Dep
    :
    a
    -
    >
    b
    Settings
      [
      Setting
        SettingName note
        :
        Value 'n'
      ]
  Table
    Table
    Name t
    Settings
      [
      Setting
        SettingName dep
        :
        Value
          RelationshipOperator < -
          Endpoint
            Name u
      ]
    Body { }
"##
    );
}

#[test]
fn comments_right_above_a_node_are_in_it() {
    assert_eq!(
        outline_with_comments(
            "// the users\n/* of the shop */\nTable users {\n  // the key\n  id int\n}"
        ),
        r##"
Root
  Table
    // the users
    /* of the shop */
    Table
    Name users
    Body
      {
      Column
        // the key
        Name id
        ColumnType
          Name int
      }
"##
    );
}

#[test]
fn a_blank_line_keeps_comments_out_of_the_node_below() {
    assert_eq!(
        outline_with_comments(
            "// license\n\n// about users\nTable users {\n  // section\n  \n  // the key\n  id int\n}"
        ),
        r##"
Root
  // license
  Table
    // about users
    Table
    Name users
    Body
      {
      // section
      Column
        // the key
        Name id
        ColumnType
          Name int
      }
"##
    );
}

#[test]
fn a_comment_after_a_brace_belongs_to_the_block() {
    assert_eq!(
        outline_with_comments(
            "Table users { // all of them\n  id int\n  indexes { // fast\n    id\n  }\n}"
        ),
        r##"
Root
  Table
    Table
    Name users
    Body
      {
      // all of them
      Column
        Name id
        ColumnType
          Name int
      IndexesBlock
        indexes
        Body
          {
          // fast
          Index
            IndexPart
              Name id
          }
      }
"##
    );
}

#[test]
fn a_comment_at_a_line_end_belongs_to_that_line() {
    assert_eq!(
        outline_with_comments(
            "Table users {\n  id int // the key\n  // the name\n  name varchar /* long */ [unique] /* once */\n} // done\nRef: a.b > c.d // link"
        ),
        r##"
Root
  Table
    Table
    Name users
    Body
      {
      Column
        Name id
        ColumnType
          Name int
        // the key
      Column
        // the name
        Name name
        ColumnType
          Name varchar
        /* long */
        Settings
          [
          Setting
            SettingName unique
          ]
        /* once */
      }
    // done
  Relationship
    Ref
    :
    RelationshipLine
      Endpoint
        Name a . b
      RelationshipOperator >
      Endpoint
        Name c . d
    // link
"##
    );
}

#[test]
fn comments_before_a_closing_brace_and_at_the_text_end_stay_there() {
    assert_eq!(
        outline_with_comments("Table users {\n  id int\n  // old: name varchar\n}\n// the end"),
        r##"
Root
  Table
    Table
    Name users
    Body
      {
      Column
        Name id
        ColumnType
          Name int
      // old: name varchar
      }
  // the end
"##
    );
}

#[test]
fn windows_line_ends_keep_comments_the_same() {
    assert_eq!(
        outline_with_comments(
            "// license\r\n\r\n// about users\r\nTable users { // all\r\n  id int // the key\r\n  // the name\r\n  name varchar\r\n}\r\n// the end\r\n"
        ),
        r##"
Root
  // license
  Table
    // about users
    Table
    Name users
    Body
      {
      // all
      Column
        Name id
        ColumnType
          Name int
        // the key
      Column
        // the name
        Name name
        ColumnType
          Name varchar
      }
  // the end
"##
    );
}

// AC: CM-05.2
#[test]
fn three_broken_blocks_give_three_problems_and_the_blocks_after_them_are_read() {
    let source = include_str!("fixtures/invalid-three-broken-blocks.dbml");
    assert_eq!(
        problems(source),
        [
            (ProblemKind::MissingClosingBrace, 2, "Table users"),
            (ProblemKind::UnreadableLine, 13, "= 12 / 3"),
            (ProblemKind::MissingClosingBracket, 23, "["),
        ]
    );
    assert_eq!(
        blocks(source),
        [
            "Table users: id, email",
            "Enum order_status: created, shipped",
            "Table orders: id, status",
            "TableGroup shop: users, orders",
            "Table payments: id, order_id",
            "Table refunds: id, payment_id",
            "Relationship: ",
        ]
    );
}

/// Checks the problems and the blocks of a broken text, and that nothing of it is lost.
#[track_caller]
fn assert_recovers(
    source: &str,
    expected_problems: &[(ProblemKind, usize, &str)],
    expected_blocks: &[&str],
) {
    assert_eq!(problems(source), expected_problems);
    assert_eq!(blocks(source), expected_blocks);
    assert_eq!(parse(source).tree.text().to_string(), source);
}

#[test]
fn a_table_that_ends_after_its_brace_is_still_a_table() {
    assert_recovers(
        "Table users {",
        &[(ProblemKind::MissingClosingBrace, 1, "Table users")],
        &["Table users: "],
    );
}

#[test]
fn a_line_nothing_reads_costs_only_that_line() {
    assert_recovers(
        "Table a {\n  id int\n  ; what\n  b int oops [pk]\n  c int\n}",
        &[
            (ProblemKind::UnreadableLine, 3, "; what"),
            (ProblemKind::UnexpectedText, 4, "oops [pk]"),
        ],
        &["Table a: id, b, c"],
    );
}

#[test]
fn a_column_without_a_type_is_still_a_column() {
    assert_recovers(
        "Table a {\n  id\n  b [pk]\n  c int\n}",
        &[
            (ProblemKind::MissingColumnType, 2, "id"),
            (ProblemKind::MissingColumnType, 3, "b"),
        ],
        &["Table a: id, b, c"],
    );
}

#[test]
fn a_list_without_its_end_stops_before_the_next_line() {
    assert_recovers(
        "Table a {\n  id int [pk,\n  b decimal(12, 2 [unique]\n  c int [\n  d int\n  indexes {\n    (b, c\n    d\n  }\n}",
        &[
            (ProblemKind::MissingClosingBracket, 2, "["),
            (ProblemKind::MissingClosingParenthesis, 3, "("),
            (ProblemKind::MissingClosingBracket, 4, "["),
            (ProblemKind::MissingClosingParenthesis, 7, "("),
        ],
        &["Table a: id, b, c, d"],
    );
    assert_recovers(
        "Table a [note: 'x' {\n  id int\n}",
        &[(ProblemKind::MissingClosingBracket, 1, "[")],
        &["Table a: id"],
    );
}

#[test]
fn a_flag_setting_on_a_line_of_its_own_stays_in_an_open_list() {
    assert_recovers(
        "Table a {\n  id int [\n    pk\n  b int [unique,\n    Not Null\n  c int [\n  d int\n}",
        &[
            (ProblemKind::MissingClosingBracket, 2, "["),
            (ProblemKind::MissingClosingBracket, 4, "["),
            (ProblemKind::MissingClosingBracket, 6, "["),
        ],
        &["Table a: id, b, c, d"],
    );
}

#[test]
fn a_header_ends_the_bodies_that_are_still_open_with_one_problem() {
    assert_recovers(
        "Table a {\n  id int\n  indexes {\n    id\n\nRecords a(id) {\n  1\n}\nTable b {\n  id int\n\nRef: a.id > b.id\nNote n {\n  'x'\n",
        &[
            (ProblemKind::MissingClosingBrace, 3, "indexes"),
            (ProblemKind::MissingClosingBrace, 9, "Table b"),
            (ProblemKind::MissingClosingBrace, 13, "Note n"),
        ],
        &[
            "Table a: id",
            "Records a: ",
            "Table b: id",
            "Relationship: ",
            "StickyNote n: ",
        ],
    );
}

#[test]
fn lines_named_like_a_block_do_not_end_a_table() {
    assert_recovers(
        "Table a {\n  Note {\n    'x'\n  }\n  Note: 'y'\n  records (id) {\n    1\n  }\n  table int\n  ref varchar [note: '{']\n  enum order_status\n}",
        &[],
        &["Table a: table, ref, enum"],
    );
}

#[test]
fn an_unknown_block_is_one_problem_with_its_braces() {
    assert_recovers(
        "Tabel users {\n  id int\n  indexes {\n    id\n  }\n}\nTable a {\n  id int\n  uniques {\n    id\n  }\n  b int\n}\nwhat is\nthis\nEnum e {\n  x\n}",
        &[
            (ProblemKind::UnknownBlock, 1, "Tabel users"),
            (ProblemKind::UnreadableLine, 9, "uniques"),
            (ProblemKind::UnknownBlock, 14, "what is"),
        ],
        &["Table a: id, b", "Enum e: x"],
    );
}

#[test]
fn a_closing_brace_without_a_block_is_a_problem() {
    assert_recovers(
        "Table a {\n  id int\n}\n}\nTable b {\n  id int\n}",
        &[(ProblemKind::UnmatchedClosingBrace, 4, "}")],
        &["Table a: id", "Table b: id"],
    );
}

#[test]
fn an_unclosed_string_is_one_problem_on_itself() {
    assert_recovers(
        "Table a {\n  id int [note: 'open, pk]\n  b int\n}",
        &[(ProblemKind::UnterminatedText, 2, "'open, pk]")],
        &["Table a: id, b"],
    );
    assert_recovers(
        "Table a {\n  id int\n  Note: '''open\n}\nTable b {\n}",
        &[(ProblemKind::UnterminatedText, 3, "'''open\n}\nTable b {\n}")],
        &["Table a: id"],
    );
}

#[test]
fn a_header_without_its_brace_or_name_keeps_its_lines() {
    assert_recovers(
        "Table a\n  id int\n}\nTable {\n  id int\n}\nTable b\nTable c [color: #fff] x {\n  id int\n}",
        &[
            (ProblemKind::MissingOpeningBrace, 1, "Table a"),
            (ProblemKind::MissingName, 4, "Table"),
            (ProblemKind::MissingOpeningBrace, 7, "Table b"),
            (ProblemKind::UnexpectedText, 8, "x"),
        ],
        &["Table a: id", "Table: id", "Table b: ", "Table c: id"],
    );
}

#[test]
fn broken_relationships_cost_only_their_line() {
    assert_recovers(
        "Ref: a.id b.id\nRef: a.id >\nRef: a.id > > b.id\nRef a.id > b.id\nRef:\nRef: a. > b.id\nRef: a.id ? > b.id\nRef {\n  a.id -> b.id\n  a.id < b.id\n}",
        &[
            (ProblemKind::MissingRelationshipOperator, 1, "a.id"),
            (ProblemKind::MissingEndpoint, 2, "a.id >"),
            (ProblemKind::MissingEndpoint, 3, "a.id >"),
            (ProblemKind::MissingRelationship, 4, "Ref a.id"),
            (ProblemKind::MissingEndpoint, 5, "Ref:"),
            (ProblemKind::MissingName, 6, "a."),
            (ProblemKind::MissingRelationshipOperator, 7, "a.id"),
            (ProblemKind::MissingEndpoint, 9, "a.id -"),
        ],
        &[
            "Relationship: ",
            "Relationship: ",
            "Relationship: ",
            "Relationship a.id: ",
            "Relationship: ",
            "Relationship: ",
            "Relationship: ",
            "Relationship: ",
        ],
    );
}

#[test]
fn missing_values_and_notes_are_problems() {
    assert_recovers(
        "Project {\n  database_type:\n  Note:\n}\nTable a {\n  id int [default: , pk]\n  b int [ref: >]\n  ~\n  Note {\n  }\n}",
        &[
            (ProblemKind::MissingValue, 2, "database_type:"),
            (ProblemKind::MissingNoteText, 3, "Note"),
            (ProblemKind::MissingValue, 6, "default:"),
            (ProblemKind::MissingEndpoint, 7, ">"),
            (ProblemKind::MissingName, 8, "~"),
            (ProblemKind::MissingNoteText, 9, "Note"),
        ],
        &["Project: database_type", "Table a: id, b"],
    );
}

#[test]
fn a_later_block_without_its_brace_ends_at_the_next_header() {
    assert_recovers(
        "TablePartial p {\n  id int\n\nTable a {\n  id int\n}",
        &[(ProblemKind::MissingClosingBrace, 1, "TablePartial p")],
        &["LaterBlock: ", "Table a: id"],
    );
}

#[test]
fn a_byte_order_mark_does_not_hide_the_first_block() {
    assert_recovers("\u{feff}Table a {\n  id int\n}", &[], &["Table a: id"]);
}

/// 40,000 of each opening in a row: the parser must neither run out of stack nor slow down with
/// the square of the length, which would make this test take minutes.
#[test]
fn long_runs_of_openings_are_read_in_one_pass() {
    for piece in [
        "{",
        "[",
        "(",
        "a.",
        "- ",
        "Table a {",
        "a [",
        "use {",
        "Ref:",
        "~",
        "\n---\n",
    ] {
        let source = format!("Table t {{ a int [{}", piece.repeat(40_000));
        assert_eq!(parse(&source).tree.text(), source.as_str());
        let source = piece.repeat(40_000);
        assert_eq!(parse(&source).tree.text(), source.as_str());
    }
}
