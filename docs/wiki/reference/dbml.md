---
title: DBML
description: How to write a schema in DBML, with an example of every part - tables, columns, relationships, indexes, checks, enums, groups, notes and rows.
---

DBML is a short language for database schemas. You can write it in
[code mode](../editor/code-mode.md), [import it](../editor/import.md#dbml)
and [export it](../editor/export.md#dbml).

## A whole schema

Paste this into code mode to try it:

```dbml
Table users {
  id bigint [pk, increment]
  email varchar(255) [not null, unique]
  created_at timestamp [not null, default: `now()`]
}

Table posts {
  id bigint [pk, increment]
  user_id bigint [not null]
  title varchar(200) [not null, note: 'Shown in lists']
}

Ref: posts.user_id > users.id [delete: cascade]
```

## Rules for writing

- **Settings** stand in `[ ]`, with commas between them.
- **Names** with a space or another sign in them need double quotes:
  `"order items"`.
- **Texts** stand in single quotes: `'Shown in lists'`. Write `\'` for a
  quote in the text.
- **Texts over several lines** stand in three single quotes: `'''`.
- **SQL** stands in backticks: `` `now()` ``.
- **Comments** start with `//` and go to the end of the line, or stand
  between `/*` and `*/`. They are for the reader of the code and are not
  shown on the canvas. To have a text on the diagram, use a `note`.
- **Keywords** can be in upper or lower case. Names cannot: `Users` and
  `users` are two tables.
- Tables, enums and relationships can come in any order.

## Tables

Each line in a table is a column: its name, its type and its settings.

```dbml
Table customers as C [headercolor: #3498DB, note: 'Everyone who ordered'] {
  id bigint [pk]
  name text
}

Table sales.orders {
  id bigint [pk]
  customer_id bigint

  Note: 'Kept for ten years'
}

Ref: sales.orders.customer_id > C.id
```

- `sales.orders` is the table `orders` in the schema `sales`.
- `as C` gives a table a short name for use in relationships.
- `headercolor` is the table's color, with 3 or 6 hex digits.
- `note` in the brackets and `Note:` in the table are the same: the table's
  comment.

## Columns

```dbml
Table products {
  id bigint [pk, increment]
  name varchar(120) [not null, unique]
  price decimal(10, 2) [not null, default: 0, check: `price >= 0`]
  is_active boolean [not null, default: true]
  status varchar(20) [default: 'draft']
  created_at timestamp [default: `now()`]
  tags "text[]" [null, note: 'Words to search for']
}
```

| Setting | Meaning |
| --- | --- |
| `pk` or `primary key` | The primary key |
| `not null` | A value is required |
| `null` | May be empty. This is so without the setting too. |
| `unique` | No value twice |
| `increment` | Counts up by itself |
| `default: ...` | The value when none is given: a number, `true`, `false`, `null`, a text in quotes or SQL in backticks |
| `` check: `...` `` | A rule in SQL. You can write several. |
| `note: '...'` | The column's comment |
| `ref: ...` | A relationship, see [below](#relationships) |

### Types

Write the types of the diagram's database. A type of more than one word needs
double quotes:

```dbml
Table measurements {
  id bigint [pk]
  weight "double precision"
  taken_at "timestamp with time zone"
}
```

On MySQL and MariaDB, `"bigint unsigned"` makes an unsigned column, and
`enum('draft', 'sent')` writes the values of an enum with the column. For
an enum with a name, see [Enums](#enums).

## Relationships

There are two ways to write one. Both mean the same.

**On a line of its own**, with `Ref`:

```dbml
Table users {
  id bigint [pk]
}

Table posts {
  id bigint [pk]
  user_id bigint
}

Ref: posts.user_id > users.id
```

**In the column**, with `ref`:

```dbml
Table users {
  id bigint [pk]
}

Table posts {
  id bigint [pk]
  user_id bigint [ref: > users.id]
}
```

When you draw a relationship on the canvas, the app writes a `Ref` line, or a
`ref` in the column if you choose that in
[Diagram settings](../editor/code-mode.md#where-relationships-are-written). One
that you wrote yourself stays as you wrote it until you apply the other choice.

Write each relationship once. If the same columns are linked twice, the
diagram shows the first one and tells you where the other is.

### Kinds

| Sign | Meaning | Example |
| --- | --- | --- |
| `>` | Many to one | `posts.user_id > users.id` |
| `<` | One to many | `users.id < posts.user_id` |
| `-` | One to one | `profiles.user_id - users.id` |
| `<>` | Many to many | `students.id <> courses.id` |

The first two lines of the table say the same thing.

### Optional sides

A `?` beside the sign says that there may be no row on that side:

- `posts.editor_id >? users.id`: a post may have no editor.
- `posts.user_id ?> users.id`: a user may have no posts.
- `posts.user_id ?>? users.id`: both.

This changes how the ends of the line are drawn. Whether the column itself
may be empty is up to its `null` or `not null`.

### Names, actions and several columns

```dbml
Table countries {
  code char(2) [pk]
}

Table shops {
  id bigint
  country_code char(2)

  indexes {
    (id, country_code) [pk]
  }
}

Table visits {
  id bigint [pk]
  shop_id bigint
  country_code char(2)
}

Ref shop_country: shops.country_code > countries.code [delete: restrict, update: cascade, color: #79AD51]

Ref: visits.(shop_id, country_code) > shops.(id, country_code)
```

- The name after `Ref` is the name of the foreign key.
- `delete` and `update` say what happens to the rows that point at a row
  that is deleted or changed: `cascade`, `restrict`, `set null`,
  `set default` or `no action`.
- `color` is the color of the line, and `note` its comment.
- For a key of several columns, write them in parentheses, in the same order
  on both sides.

These settings and the name need the `Ref` form. In a column, `ref` takes
only the sign and the other column.

## Indexes

```dbml
Table bookings {
  id bigint
  country varchar(60)
  created_at timestamp

  indexes {
    (id, country) [pk]
    created_at
    (country, created_at [desc]) [unique, name: 'bookings_country_date']
    country [type: hash, note: 'For the country page']
    `lower(country)`
  }
}
```

- An index is one column, several in parentheses, or SQL in backticks.
- `[pk]` on several columns makes a primary key of them together.
- `desc` sorts a column from high to low. It stands inside the parentheses.
- `type` is the method of the index, such as `btree` or `hash`.

## Checks

A rule for one column can stand in the column, as `check:`. Rules for the
whole table, or with a name, stand in `checks`:

```dbml
Table events {
  id bigint [pk]
  starts_at timestamp
  ends_at timestamp

  checks {
    `ends_at > starts_at` [name: 'ends_after_start']
  }
}
```

## Enums

```dbml
Enum order_status {
  new
  paid [note: 'The money has arrived']
  "on hold"
}

Table orders {
  id bigint [pk]
  status order_status [not null, default: 'new']
}
```

Use the enum's name as the type of a column. An enum can be in a schema, such
as `Enum sales.order_status`.

## Groups

```dbml
Table products {
  id bigint [pk]
}

Table prices {
  id bigint [pk]
}

TableGroup catalog [color: #3498DB, note: 'What we sell'] {
  products
  prices
}
```

A table is in one group. If two groups name it, it stays in the first.

## Sticky notes

```dbml
Note reminder {
  'Ask about refunds'
}

Note todo {
  '''
  - Add invoices
  - Check the prices
  '''
}
```

This `Note` stands outside every table and has a name. It is a sticky note on
the canvas. Its color is chosen there: a `color` in the code is not used.

## Rows

Sample rows can stand in the table, or outside with the table's name:

```dbml
Table countries {
  code char(2) [pk]
  name text

  records (code, name) {
    'BD', 'Bangladesh'
    'NO', 'Norway'
  }
}

Table currencies {
  code char(3) [pk]
  digits int
}

records currencies(code, digits) {
  'BDT', 2
  'JPY', 0
}
```

Values are texts in quotes, numbers, `true`, `false`, `null` or SQL in
backticks. Rows are kept with the diagram, but the canvas does not show them
and the SQL export leaves them out.

## Project

```dbml
Project online_shop {
  Note: 'Orders and customers of the shop'
}
```

The name and the note become the diagram's name and description.

`database_type: 'PostgreSQL'` in the project names the database when you
[import](../editor/import.md) the text. In code mode it changes nothing, and a
notice appears if it is not the diagram's own database. To change that, see
[Databases](../editor/databases.md#switch-to-another-database).

## What is not supported

The following can stand in your code. It is kept as you wrote it, with the
notice "Not shown on the diagram yet", but it does nothing:

- `TablePartial`, and `~name` in a table that uses one. The columns of the
  partial are not added to the table.
- `DiagramView`
- `Dep` and `Dependency`
- `Metadata`
- `use`, `reuse` and `import`, which read other files
- the settings `inactive` on a relationship, and `dep` and `example` on a
  column
- settings of your own, such as `owner: 'sales'`

DBML has no words for these. You set them on the canvas, and they are not in
the code:

- positions, sizes, collapsed tables and the shape of lines
- the prefix length of an index on MySQL and MariaDB
- the color and text size of sticky notes
