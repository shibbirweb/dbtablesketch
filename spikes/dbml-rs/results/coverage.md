# dbml-rs 1.0.1 coverage

Written by `cargo run --release` in `spikes/dbml-rs/`. "Grammar" is `parse_dbml_unchecked` (syntax only); "Checked" is `parse_dbml` (syntax plus the crate's semantic checks).

Fixtures: 56. Grammar parsed: 42. Checked parsed: 35.

Span check (identifier and literal spans slice the source to their `raw` text): 351 checked, 0 mismatched.

| Fixture | Grammar | Checked |
|---|---|---|
| `checks-block.dbml` | failed at 6:10: expected col_type | failed at 6:10: expected col_type |
| `column-check-multiple.dbml` | parsed | failed at 3:34: Duplicate attribute key |
| `column-check-single.dbml` | parsed | parsed |
| `column-default-boolean-and-null.dbml` | parsed | failed at 5:34: Default null in non-nullable: the default value cannot be null in non-nullable field |
| `column-default-decimal.dbml` | parsed | parsed |
| `column-default-escaped-string.dbml` | failed at 3:28: expected triple_quoted_string | failed at 3:28: expected triple_quoted_string |
| `column-default-expression.dbml` | parsed | parsed |
| `column-default-negative-number.dbml` | failed at 3:25: expected double_quoted_string, spaced_var, or value | failed at 3:25: expected double_quoted_string, spaced_var, or value |
| `column-default-number.dbml` | parsed | parsed |
| `column-default-scientific-number.dbml` | failed at 3:26: expected backquoted_quoted_string, string_value, or boolean_value | failed at 3:26: expected backquoted_quoted_string, string_value, or boolean_value |
| `column-default-string.dbml` | parsed | panicked: index out of bounds: the len is 0 but the index is 0 |
| `column-increment.dbml` | parsed | parsed |
| `column-inline-ref.dbml` | parsed | parsed |
| `column-note.dbml` | parsed | parsed |
| `column-null-not-null.dbml` | parsed | parsed |
| `column-primary-key.dbml` | parsed | parsed |
| `column-type-arrays.dbml` | parsed | parsed |
| `column-type-params-with-space.dbml` | failed at 3:20: expected value | failed at 3:20: expected value |
| `column-type-params.dbml` | parsed | parsed |
| `column-type-quoted-with-spaces.dbml` | parsed | parsed |
| `column-unique.dbml` | parsed | parsed |
| `comments-line-and-block.dbml` | parsed | parsed |
| `enum-schema-prefix.dbml` | parsed | parsed |
| `enum-with-value-notes.dbml` | parsed | parsed |
| `every-branch-schema.dbml` | failed at 3:20: expected triple_quoted_string | failed at 3:20: expected triple_quoted_string |
| `index-expression.dbml` | parsed | failed at 7:5: Duplicate index key |
| `index-settings.dbml` | parsed | failed at 10:27: Invalid indexes setting: can specify either 'pk', 'unique', or 'type' within a setting |
| `index-single-and-composite.dbml` | parsed | parsed |
| `index-sort-order.dbml` | failed at 7:5: expected indexes_ident or indexes_multi | failed at 7:5: expected indexes_ident or indexes_multi |
| `invalid-missing-brace.dbml` | failed at 5:13: expected ident, note_decl, indexes_decl, or col_settings | failed at 5:13: expected ident, note_decl, indexes_decl, or col_settings |
| `invalid-ref-missing-column.dbml` | parsed | failed at 10:12: Column not found |
| `invalid-unknown-setting.dbml` | parsed | parsed |
| `note-escaped-quotes.dbml` | failed at 2:21: expected triple_quoted_string | failed at 2:21: expected triple_quoted_string |
| `note-multi-line-string.dbml` | parsed | parsed |
| `project-block.dbml` | parsed | parsed |
| `records-inside-table.dbml` | failed at 6:11: expected col_type | failed at 6:11: expected col_type |
| `records-outside-table.dbml` | failed at 7:1: expected EOI, ref_decl, note_decl, enum_decl, table_decl, table_group_decl, or project_decl | failed at 7:1: expected EOI, ref_decl, note_decl, enum_decl, table_decl, table_group_decl, or project_decl |
| `ref-composite.dbml` | parsed | parsed |
| `ref-cross-schema.dbml` | parsed | parsed |
| `ref-long-form.dbml` | parsed | parsed |
| `ref-named.dbml` | parsed | parsed |
| `ref-note-setting.dbml` | parsed | parsed |
| `ref-operators.dbml` | parsed | parsed |
| `ref-optional-sides.dbml` | failed at 7:22: expected ident | failed at 7:22: expected ident |
| `ref-settings.dbml` | parsed | parsed |
| `ref-short-form.dbml` | parsed | parsed |
| `sticky-note-color.dbml` | failed at 1:1: expected schema | failed at 1:1: expected schema |
| `sticky-note.dbml` | failed at 5:1: expected EOI, ref_decl, note_decl, enum_decl, table_decl, table_group_decl, or project_decl | failed at 5:1: expected EOI, ref_decl, note_decl, enum_decl, table_decl, table_group_decl, or project_decl |
| `table-alias.dbml` | parsed | failed at 10:6: Table not found |
| `table-basic.dbml` | parsed | parsed |
| `table-group-basic.dbml` | parsed | parsed |
| `table-group-color-and-note.dbml` | parsed | parsed |
| `table-headercolor.dbml` | parsed | parsed |
| `table-note-block.dbml` | parsed | parsed |
| `table-note-setting.dbml` | parsed | parsed |
| `table-schema-prefix.dbml` | parsed | parsed |

## What the tree holds per fixture

### checks-block.dbml

Grammar: failed at 6:10: expected col_type

### column-check-multiple.dbml

```text
table defaults alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  column price type raw="int" name=Raw("int") args=[] arrays=[]
    pk=false unique=false nullable=None increment=false default=None note=None
    attributes=[check: "`price > 0`" as Expr("price > 0"), check: "`price < 1000000`" as Expr("price < 1000000")]
```

### column-check-single.dbml

```text
table defaults alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  column price type raw="int" name=Raw("int") args=[] arrays=[]
    pk=false unique=false nullable=None increment=false default=None note=None
    attributes=[check: "`price > 0`" as Expr("price > 0")]
```

### column-default-boolean-and-null.dbml

```text
table defaults alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  column active type raw="boolean" name=Raw("boolean") args=[] arrays=[]
    pk=false unique=false nullable=None increment=false default=Some(Bool(true)) note=None
    attributes=[default: "true" as Bool(true)]
  column archived type raw="boolean" name=Raw("boolean") args=[] arrays=[]
    pk=false unique=false nullable=None increment=false default=Some(Bool(false)) note=None
    attributes=[default: "false" as Bool(false)]
  column deleted_at type raw="timestamp" name=Raw("timestamp") args=[] arrays=[]
    pk=false unique=false nullable=None increment=false default=Some(Null) note=None
    attributes=[default: "null" as Null]
```

### column-default-decimal.dbml

```text
table defaults alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  column rate type raw="decimal" name=Raw("decimal") args=[] arrays=[]
    pk=false unique=false nullable=None increment=false default=Some(Decimal(1.25)) note=None
    attributes=[default: "1.25" as Decimal(1.25)]
```

### column-default-escaped-string.dbml

Grammar: failed at 3:28: expected triple_quoted_string

### column-default-expression.dbml

```text
table defaults alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  column created_at type raw="timestamp" name=Raw("timestamp") args=[] arrays=[]
    pk=false unique=false nullable=None increment=false default=Some(Expr("now()")) note=None
    attributes=[default: "`now()`" as Expr("now()")]
```

### column-default-negative-number.dbml

Grammar: failed at 3:25: expected double_quoted_string, spaced_var, or value

### column-default-number.dbml

```text
table defaults alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  column count type raw="int" name=Raw("int") args=[] arrays=[]
    pk=false unique=false nullable=None increment=false default=Some(Integer(0)) note=None
    attributes=[default: "0" as Integer(0)]
```

### column-default-scientific-number.dbml

Grammar: failed at 3:26: expected backquoted_quoted_string, string_value, or boolean_value

### column-default-string.dbml

```text
table defaults alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  column status type raw="varchar" name=Raw("varchar") args=[] arrays=[]
    pk=false unique=false nullable=None increment=false default=Some(String("new")) note=None
    attributes=[default: "'new'" as String("new")]
```

### column-increment.dbml

```text
table users alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=true default=None note=None
    attributes=[pk, increment]
```

### column-inline-ref.dbml

```text
table users alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
table posts alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  column user_id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=false unique=false nullable=None increment=false default=None note=None
    inline ref Many2One users.(id)
    attributes=[]
table reviews alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  column user_id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=false unique=false nullable=Some(NotNull) increment=false default=None note=None
    inline ref Many2One users.(id)
    attributes=[not null]
```

### column-note.dbml

```text
table users alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=Some("The user id")
    attributes=[pk, note: "'The user id'" as String("The user id")]
  column email type raw="varchar" name=Raw("varchar") args=[] arrays=[]
    pk=false unique=false nullable=None increment=false default=None note=Some("Double quoted note")
    attributes=[note: "\"Double quoted note\"" as String("Double quoted note")]
```

### column-null-not-null.dbml

```text
table users alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  column email type raw="varchar" name=Raw("varchar") args=[] arrays=[]
    pk=false unique=false nullable=Some(NotNull) increment=false default=None note=None
    attributes=[not null]
  column nickname type raw="varchar" name=Raw("varchar") args=[] arrays=[]
    pk=false unique=false nullable=Some(Null) increment=false default=None note=None
    attributes=[null]
```

### column-primary-key.dbml

```text
table users alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
table posts alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[primary key]
```

### column-type-arrays.dbml

```text
table defaults alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  column tags type raw="text[]" name=Raw("text") args=[] arrays=[None]
  column grid type raw="\"int[][]\"" name=Raw("int") args=[] arrays=[None, None]
```

### column-type-params-with-space.dbml

Grammar: failed at 3:20: expected value

### column-type-params.dbml

```text
table defaults alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  column name type raw="varchar(255)" name=Raw("varchar") args=[Integer(255)] arrays=[]
  column price type raw="decimal(12,2)" name=Raw("decimal") args=[Integer(12), Integer(2)] arrays=[]
```

### column-type-quoted-with-spaces.dbml

```text
table defaults alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  column weight type raw="\"double precision\"" name=Raw("double precision") args=[] arrays=[]
  column unsigned_id type raw="\"bigint unsigned\"" name=Raw("bigint unsigned") args=[] arrays=[]
  column created_at type raw="\"timestamp with time zone\"" name=Raw("timestamp with time zone") args=[] arrays=[]
```

### column-unique.dbml

```text
table users alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  column email type raw="varchar" name=Raw("varchar") args=[] arrays=[]
    pk=false unique=true nullable=Some(NotNull) increment=false default=None note=None
    attributes=[unique, not null]
```

### comments-line-and-block.dbml

```text
table users alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  column name type raw="varchar" name=Raw("varchar") args=[] arrays=[]
```

### enum-schema-prefix.dbml

```text
enum v2.job_status
  value created note=None
  value running note=None
table jobs alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  column status type raw="v2.job_status" name=Raw("v2.job_status") args=[] arrays=[]
```

### enum-with-value-notes.dbml

```text
enum job_status
  value created note=Some("Waiting to be processed")
  value running note=None
  value done note=None
  value "Not Yet Set" note=None
table jobs alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  column status type raw="job_status" name=Raw("job_status") args=[] arrays=[]
```

### every-branch-schema.dbml

Grammar: failed at 3:20: expected triple_quoted_string

### index-expression.dbml

```text
table bookings alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  column country type raw="varchar" name=Raw("varchar") args=[] arrays=[]
  index (expression `lower(country)`) type=None unique=false pk=false name=None note=None attributes=[]
  index (expression `id*2`) type=None unique=false pk=false name=None note=None attributes=[]
  index (expression `id*3`, expression `getdate()`) type=None unique=false pk=false name=None note=None attributes=[]
  index (expression `id*3`, id) type=None unique=false pk=false name=None note=None attributes=[]
```

### index-settings.dbml

```text
table bookings alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
  column country type raw="varchar" name=Raw("varchar") args=[] arrays=[]
  column created_at type raw="timestamp" name=Raw("timestamp") args=[] arrays=[]
  index (id) type=None unique=false pk=true name=None note=None attributes=[pk]
  index (created_at) type=None unique=false pk=false name=Some("created_at_index") note=Some("Date") attributes=[name: "'created_at_index'" as String("created_at_index"), note: "'Date'" as String("Date")]
  index (country) type=Some(Hash) unique=false pk=false name=None note=None attributes=[type: "hash" as Enum("hash")]
  index (country, created_at) type=Some(BTree) unique=true pk=false name=Some("country_date") note=None attributes=[unique, type: "btree" as Enum("btree"), name: "'country_date'" as String("country_date")]
```

### index-single-and-composite.dbml

```text
table bookings alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
  column country type raw="varchar" name=Raw("varchar") args=[] arrays=[]
  column booking_date type raw="date" name=Raw("date") args=[] arrays=[]
  index (booking_date) type=None unique=false pk=false name=None note=None attributes=[]
  index (id, country) type=None unique=false pk=true name=None note=None attributes=[pk]
  index (country, booking_date) type=None unique=true pk=false name=None note=None attributes=[unique]
```

### index-sort-order.dbml

Grammar: failed at 7:5: expected indexes_ident or indexes_multi

### invalid-missing-brace.dbml

Grammar: failed at 5:13: expected ident, note_decl, indexes_decl, or col_settings

### invalid-ref-missing-column.dbml

```text
table users alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
table posts alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  column user_id type raw="int" name=Raw("int") args=[] arrays=[]
ref name=none posts.(author_id) Many2One users.(id) settings=[] on_delete=None on_update=None
```

### invalid-unknown-setting.dbml

```text
table users alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk, shiny]
```

### note-escaped-quotes.dbml

Grammar: failed at 2:21: expected triple_quoted_string

### note-multi-line-string.dbml

```text
project online_shop database_type=None note="'''\n  # Online shop\n  Orders and customers.\n  '''" as String("# Online shop\n  Orders and customers.\n  ")
table orders alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  column status type raw="varchar" name=Raw("varchar") args=[] arrays=[]
    pk=false unique=false nullable=None increment=false default=None note=Some("1 = processing,\n  2 = shipped\n  ")
    attributes=[note: "'''\n  1 = processing,\n  2 = shipped\n  '''" as String("1 = processing,\n  2 = shipped\n  ")]
```

### project-block.dbml

```text
project online_shop database_type=Some(PostgreSQL) note="'Orders and customers'" as String("Orders and customers")
  property database_type: "'PostgreSQL'" as String("PostgreSQL")
table users alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
```

### records-inside-table.dbml

Grammar: failed at 6:11: expected col_type

### records-outside-table.dbml

Grammar: failed at 7:1: expected EOI, ref_decl, note_decl, enum_decl, table_decl, table_group_decl, or project_decl

### ref-composite.dbml

```text
table merchants alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
  column country_code type raw="varchar" name=Raw("varchar") args=[] arrays=[]
  index (id, country_code) type=None unique=false pk=true name=None note=None attributes=[pk]
table merchant_periods alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  column merchant_id type raw="int" name=Raw("int") args=[] arrays=[]
  column country_code type raw="varchar" name=Raw("varchar") args=[] arrays=[]
ref name=none merchant_periods.(merchant_id, country_code) Many2One merchants.(id, country_code) settings=[] on_delete=None on_update=None
```

### ref-cross-schema.dbml

```text
table core.users alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
table blogging.posts alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  column user_id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=false unique=false nullable=None increment=false default=None note=None
    inline ref Many2One core.users.(id)
    attributes=[]
  column editor_id type raw="int" name=Raw("int") args=[] arrays=[]
ref name=none blogging.posts.(editor_id) Many2One core.users.(id) settings=[] on_delete=None on_update=None
```

### ref-long-form.dbml

```text
table users alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
table posts alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  column user_id type raw="int" name=Raw("int") args=[] arrays=[]
ref name=none posts.(user_id) Many2One users.(id) settings=[] on_delete=None on_update=None
```

### ref-named.dbml

```text
table users alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
table posts alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  column user_id type raw="int" name=Raw("int") args=[] arrays=[]
  column editor_id type raw="int" name=Raw("int") args=[] arrays=[]
ref name=post_author posts.(user_id) Many2One users.(id) settings=[] on_delete=None on_update=None
ref name="post editor" posts.(editor_id) Many2One users.(id) settings=[] on_delete=None on_update=None
```

### ref-note-setting.dbml

```text
table users alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
table posts alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  column user_id type raw="int" name=Raw("int") args=[] arrays=[]
ref name=none posts.(user_id) Many2One users.(id) settings=[note: "'The author of the post'" as String("The author of the post")] on_delete=None on_update=None
```

### ref-operators.dbml

```text
table users alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
table user_infos alias=none settings=[]
  column user_id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
table posts alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  column user_id type raw="int" name=Raw("int") args=[] arrays=[]
  column editor_id type raw="int" name=Raw("int") args=[] arrays=[]
table authors alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
table books alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
ref name=none users.(id) One2Many posts.(user_id) settings=[] on_delete=None on_update=None
ref name=none posts.(editor_id) Many2One users.(id) settings=[] on_delete=None on_update=None
ref name=none users.(id) One2One user_infos.(user_id) settings=[] on_delete=None on_update=None
ref name=none authors.(id) Many2Many books.(id) settings=[] on_delete=None on_update=None
```

### ref-optional-sides.dbml

Grammar: failed at 7:22: expected ident

### ref-settings.dbml

```text
table merchants alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
table products alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  column merchant_id type raw="int" name=Raw("int") args=[] arrays=[]
  column owner_id type raw="int" name=Raw("int") args=[] arrays=[]
ref name=none products.(merchant_id) Many2One merchants.(id) settings=[delete: "cascade" as Enum("cascade"), update: "no action" as Enum("no action"), color: "#79AD51" as HexColor("#79AD51")] on_delete=Some(Cascade) on_update=Some(NoAction)
ref name=none products.(owner_id) Many2One merchants.(id) settings=[delete: "set null" as Enum("set null"), update: "restrict" as Enum("restrict")] on_delete=Some(SetNull) on_update=Some(Restrict)
```

### ref-short-form.dbml

```text
table users alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
table posts alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  column user_id type raw="int" name=Raw("int") args=[] arrays=[]
ref name=none posts.(user_id) Many2One users.(id) settings=[] on_delete=None on_update=None
```

### sticky-note-color.dbml

Grammar: failed at 1:1: expected schema

### sticky-note.dbml

Grammar: failed at 5:1: expected EOI, ref_decl, note_decl, enum_decl, table_decl, table_group_decl, or project_decl

### table-alias.dbml

```text
table very_long_user_table alias=U settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
table posts alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  column user_id type raw="int" name=Raw("int") args=[] arrays=[]
ref name=none U.(id) One2Many posts.(user_id) settings=[] on_delete=None on_update=None
```

### table-basic.dbml

```text
table users alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  column name type raw="varchar" name=Raw("varchar") args=[] arrays=[]
```

### table-group-basic.dbml

```text
table merchants alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
table countries alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
table group e_commerce settings=[] note=none
  member merchants
  member countries
```

### table-group-color-and-note.dbml

```text
table merchants alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
table countries alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
table group e_commerce settings=[color: "#3498DB" as HexColor("#3498DB"), note: "'Tables of the shop'" as String("Tables of the shop")] note=none
  member merchants
  member countries
table group "billing tables" settings=[] note="'Billing'" as String("Billing")
  member merchants
```

### table-headercolor.dbml

```text
table users alias=none settings=[headercolor: "#3498DB" as HexColor("#3498DB")]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
table posts alias=none settings=[headercolor: "#fff" as HexColor("#fff")]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
```

### table-note-block.dbml

```text
table users alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  note "'Stores user data'" as String("Stores user data")
table posts alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
  note "'Stores posts'" as String("Stores posts")
```

### table-note-setting.dbml

```text
table users alias=none settings=[note: "'Stores user data'" as String("Stores user data")]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
```

### table-schema-prefix.dbml

```text
table sales.orders alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
table "old data"."order-lines" alias=none settings=[]
  column id type raw="int" name=Raw("int") args=[] arrays=[]
    pk=true unique=false nullable=None increment=false default=None note=None
    attributes=[pk]
```

