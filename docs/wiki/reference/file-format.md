---
title: Diagram file format
description: What is in a .dbts.json file, how versions of the format work, and how to check or make a file with a program.
---

A `.dbts.json` file holds one diagram. You get one from
[**File > Save as**](../editor/saving.md#keep-a-diagram-in-a-file), or from
[**File > Export > JSON**](../editor/export.md#json).

You do not need this page to use the files. It is for people who compare them,
keep them in Git, or read and write them with a program.

## The file

It is JSON text in UTF-8, indented with two spaces. The fields are always in
the same order, so a small change to the diagram is a small change in the file.

This is a whole file, a PostgreSQL diagram with one table:

```json
{
  "format": "dbtablesketch",
  "format_version": 8,
  "id": "my-shop",
  "name": "Shop",
  "description": "",
  "dialect": "postgresql",
  "settings": {
    "default_table_color": "auto",
    "default_column_type": { "name": "bigint", "params": [], "array_dims": 0 },
    "comments_collapsed": false,
    "autosave_seconds": 20,
    "relationship_style": "crows_foot",
    "code_relationships": "separate"
  },
  "schema": {
    "schemas": [],
    "enums": [],
    "tables": [
      {
        "id": "users",
        "schema_id": null,
        "name": "users",
        "alias": null,
        "comment": "Everyone with an account",
        "color": null,
        "group_id": null,
        "columns": [
          {
            "id": "users-email",
            "name": "email",
            "type": { "name": "varchar", "params": [255], "array_dims": 0 },
            "nullable": false,
            "primary_key": true,
            "unique": false,
            "auto_increment": false,
            "identity": null,
            "unsigned": false,
            "default": null,
            "checks": [],
            "comment": ""
          }
        ],
        "indexes": [],
        "checks": [],
        "records": null
      }
    ],
    "relationships": [],
    "groups": [],
    "notes": []
  },
  "layout": {
    "tables": {
      "users": { "x": 0, "y": 0, "width": 260, "collapsed": false, "locked": false }
    },
    "groups": {},
    "notes": {},
    "relationships": {}
  },
  "dbml_text": null,
  "meta": {
    "created_at": "2026-12-25T10:00:00Z",
    "updated_at": "2026-12-25T10:00:00Z",
    "app_version": "0.1.0"
  }
}
```

## The parts

| Field | What it holds |
| --- | --- |
| `format` | Always `dbtablesketch`. A diagram file is recognized by it |
| `format_version` | The [version of the format](#versions-of-the-format), now `8` |
| `id` | The diagram's own id |
| `name`, `description` | As in [Diagram settings](../editor/databases.md#diagram-settings) |
| `dialect` | The database: `mysql`, `mariadb`, `postgresql`, `sqlserver` or `sqlite` |
| `settings` | The other diagram settings. `code_relationships` is where the code has [relationships](./dbml.md#relationships): `separate` or `in_column` |
| `schema` | Schemas, enums, tables with their columns and indexes, relationships, groups and notes |
| `layout` | Where things are on the canvas, and the lines you shaped |
| `dbml_text` | The text of [code mode](../editor/code-mode.md) as you wrote it, or `null` if you have not written any |
| `meta` | When the diagram was made and last changed, and the version of the app that wrote the file |

- **Everything has an `id`**, and the parts refer to each other by it. A
  relationship names the ids of its tables and columns, and `layout` has the
  position of each table under the table's id. The app makes long random ids,
  but any text works.
- **A relationship goes from the foreign key**: `from` is the table that has
  it, and `to` is the table it points to.

The [versions](../editor/versions.md) you tagged are not in the file, and
neither is the part of the canvas you were looking at.

## Versions of the format

`format_version` is the version of the format. It is not the version of the
app, and goes up by one with every change to the format.

- **An older file** opens as usual. It is brought up to date, and the next save
  writes it in the current version.
- **A newer file** opens read-only, so that nothing in it is lost. If too much
  has changed, it does not open, and the app says that it needs an update.

## Make or check a file with a program

The
[JSON Schema of the format](https://github.com/shibbirweb/dbtablesketch/blob/develop/packages/file-format/schema/dbtablesketch.schema.json)
lists every field. Any validator for JSON Schema 2020-12 can check a file with
it.

The app is strict when it opens a file:

- Every field must be there, also an empty one.
- A field that the format does not have is an error.
- A mistake stops the whole file from opening.

To make a diagram from a program, [DBML](./dbml.md) or SQL is easier to write,
and tables are placed for you. A [link](../editor/links-and-tools.md) can hold
either one.
