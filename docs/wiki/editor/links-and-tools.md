---
title: Links and tools
description: Links that open a schema as a new diagram, and small pages that turn SQL or DBML into a diagram or format SQL.
---

## Links that open a diagram

A link can hold a schema. Whoever opens it gets a new diagram of their own
from it. Use one in a README, a wiki or a script.

Add one of these to the address of the app:

| Add | What it opens |
| --- | --- |
| `#ddl=` | SQL |
| `#dbml=` | DBML |
| `#gh=` | A public GitHub repository or file, as in [Import](./import.md#from-github) |
| `#patch=` | A list of changes, see [Links made by a program](#links-made-by-a-program) |

For example, this opens a PostgreSQL diagram with one table:

```text
https://shibbir.me/dbtablesketch/app/?driver=pgsql#ddl=CREATE%20TABLE%20users%20(id%20bigint%20PRIMARY%20KEY)%3B
```

The text after the `=` must be percent-encoded. In JavaScript,
`encodeURIComponent` does that:

```js
const sql = "CREATE TABLE users (id bigint PRIMARY KEY);";
const link =
  "https://shibbir.me/dbtablesketch/app/?driver=pgsql#ddl=" + encodeURIComponent(sql);
```

For your own server, use its address in place of the first part. Someone who
is not signed in gets the diagram in the
[playground](../self-hosting/accounts-and-settings.md#the-playground), at
`/draw`, if it is turned on.

- **The text stays private.** A browser does not send what comes after `#` to
  a server. But everyone who has the link can read the schema in it.
- **Nothing is saved** until you press **Save**. Each time the link is opened,
  it makes a new diagram, so changes do not come back to the link.
- **What was left out** is listed once when the diagram opens, as in the
  import log.
- **Keep links short.** Some programs cut long addresses. For a large schema,
  put the file on GitHub and use `#gh=`.

In [code mode](./code-mode.md#format-download-and-share), **Copy DBML link**
makes such a link for you. To share a whole diagram with its layout, use a
[snapshot link](../sharing/snapshot-links.md).

### Name the database

Put `?driver=` before the `#`. Without it, the database is detected from the
text.

| Database | Value |
| --- | --- |
| MySQL | `mysql` |
| MariaDB | `mariadb` |
| PostgreSQL | `pgsql` or `postgresql` |
| SQL Server | `sqlsrv` |
| SQLite | `sqlite` |

Without a `#` part, `?driver=` starts a new, empty diagram for that database:

```text
https://shibbir.me/dbtablesketch/app/?driver=sqlite
```

### Links made by a program

`#patch=` takes JSON with a list of changes, which are made on a new, empty
diagram. SQL and DBML are easier to write. Use this when a program has the
schema as data already.

This one makes two tables and a relationship between them:

```json
{
  "ops": [
    {
      "op": "table.add",
      "table": {
        "id": "users",
        "name": "users",
        "columns": [
          {
            "id": "users_id",
            "name": "id",
            "type": { "name": "bigint", "params": [], "array_dims": 0 },
            "primary_key": true
          }
        ]
      }
    },
    {
      "op": "table.add",
      "table": {
        "id": "posts",
        "name": "posts",
        "columns": [
          {
            "id": "posts_user_id",
            "name": "user_id",
            "type": { "name": "bigint", "params": [], "array_dims": 0 }
          }
        ]
      }
    },
    {
      "op": "relationship.add",
      "relationship": {
        "id": "posts_users",
        "kind": "many_to_one",
        "from": { "table_id": "posts", "column_ids": ["posts_user_id"] },
        "to": { "table_id": "users", "column_ids": ["users_id"] }
      }
    }
  ]
}
```

- Choose any `id` you like. It only connects the changes of one link with
  each other.
- A table without a `position` is placed for you.
- Groups (`group.add`) and sticky notes (`note.add`) can be added too.
- Without `?driver=`, the diagram is for MySQL.
- If one change cannot be made, nothing opens, and the message says which one
  it was and why.

## Tools

**Tools**, on the list of your diagrams, has three small pages. They work
without opening the editor, and what you paste stays in your browser. On a
self-hosted server they open without signing in.

### SQL to diagram and DBML to diagram

1. Paste the text.
2. Leave **Database** on **Auto-detect**, or choose one.
3. Look at **What the diagram will have**: the counts, and what was skipped
   or where the text has an error.
4. Click **Create diagram**.

What is read and what is left out is the same as in [Import](./import.md).

On this site, the diagram is saved where your
[new diagrams go](./saving.md#choose-where-new-diagrams-go). On a server it is
not saved until you press **Save**. If you are not signed in there, it opens in
the playground, or you are asked to sign in first and your text is kept.

### SQL formatter

Paste SQL, and the formatted text appears beside it. For example,

```sql
select u.id, count(*) as orders from users u left join orders o on o.user_id = u.id where u.active = 1 and o.status = 'paid' group by u.id;
```

becomes

```sql
select
  u.id,
  count(*) as orders
from
  users u
  left join orders o on o.user_id = u.id
where
  u.active = 1
  and o.status = 'paid'
group by
  u.id;
```

Choose the database the SQL is for, since each has its own way to write names
and strings.

**Options** has the indent, the case of keywords and names, how long a
bracket may be before it is broken over lines (**Width**), where `AND`, `OR`
and the semicolon go, and more. This browser remembers them. **Reset
options** goes back to the first settings.

Only spaces, line breaks and, if you ask for it, upper and lower case change.
Comments, strings and quoted names stay as they are. If a string or comment
is not closed, the page says where.

**Copy** takes the result. **Turn this into a diagram** opens it in SQL to
diagram.
