# dbml-rs 1.0.1 lossless check

Fixture `comments-line-and-block.dbml`:

```dbml
// The users of the shop
Table users {
  id int [pk] // the primary key
  /* the login name,
     unique per user */
  name varchar
}
```

## 1. Comments in the tree

- `The users of the shop`: in the source true, in the tree false
- `the primary key`: in the source true, in the tree false
- `the login name`: in the source true, in the tree false

## 2. Spans of the table's nodes

| Node | Span | Source text |
|---|---|---|
| whole file | 0..134 | `// The users of the shop\nTable users {\n  id int [pk] // the primary key\n  /* the login name,\n     unique per user */\n  name varchar\n}\n` |
| table | 25..133 | `Table users {\n  id int [pk] // the primary key\n  /* the login name,\n     unique per user */\n  name varchar\n}` |
| table name | 31..36 | `users` |
| column id | 41..52 | `id int [pk]` |
| column id name | 41..43 | `id` |
| column id type | 44..47 | `int` |
| column id settings | 48..52 | `[pk]` |
| column name | 119..132 | `name varchar\n` |
| column name name | 119..123 | `name` |
| column name type | 124..131 | `varchar` |

## 3. Rebuild from the tree alone (a printer we would write)

```dbml
Table users {
  id int [pk]
  name varchar
}
```

Equal to the source: false.

## 4. Gaps between the table's child spans

- gap 25..31: `Table `
- gap 37..41: `{\n  `
- gap 52..119: ` // the primary key\n  /* the login name,\n     unique per user */\n  `
- gap 132..133: `}`

## 5. Rename column `name` to `login_name` by splicing its span

```dbml
// The users of the shop
Table users {
  id int [pk] // the primary key
  /* the login name,
     unique per user */
  login_name varchar
}
```

Comments kept: true. Re-parses: true.

## 6. Delete column `id` by its span alone

```dbml
// The users of the shop
Table users {
   // the primary key
  /* the login name,
     unique per user */
  name varchar
}
```

The column's trailing comment `// the primary key` is left behind: true.

## 7. Insert column `email varchar [unique]` after the last column

```dbml
// The users of the shop
Table users {
  id int [pk] // the primary key
  /* the login name,
     unique per user */
  name varchar

  email varchar [unique]}
```

Re-parses: true.

## 8. Where node spans end

| Source | Node | Span text |
|---|---|---|
| `Table users {\n  name varchar // the login\n}\n` | table identifier | `users ` |
| `Table users {\n  name varchar // the login\n}\n` | column name | `name varchar // the login\n` |
| `Table users {\n  name varchar [unique] // the login\n}\n` | table identifier | `users ` |
| `Table users {\n  name varchar [unique] // the login\n}\n` | column name | `name varchar [unique]` |
| `Table users // the users\n{\n  id int\n}\n` | table identifier | `users // the users\n` |
| `Table users // the users\n{\n  id int\n}\n` | column id | `id int\n` |

