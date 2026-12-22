//! DB-10.5 and DB-10.4: SQLite's SQL writer against the TypeScript core's
//! (`ts-core/export/sqlite-sql.test.ts`): the same diagram gives the same bytes.

use serde_json::{Value, json};

use super::{SqlDialect, SqlWriteOptions, SqliteDialect, write_sql};
use crate::model::{ColumnDefault, Diagram};

const EMPTY_DIAGRAM_FILE: &str =
    include_str!("../../../../../packages/file-format/fixtures/valid/empty.dbts.json");

/// The schema of the TypeScript `sqliteHardCases`.
const SQLITE_HARD_CASES_SCHEMA: &str = r#"{
 "schemas": [],
 "enums": [
  {
   "id": "e-status",
   "schema_id": null,
   "name": "loan_status",
   "values": [
    {
     "name": "out",
     "comment": ""
    },
    {
     "name": "it's late",
     "comment": ""
    }
   ],
   "comment": ""
  }
 ],
 "tables": [
  {
   "id": "loans",
   "schema_id": null,
   "name": "loans",
   "alias": null,
   "comment": "Books on loan\nand when they are due",
   "color": null,
   "group_id": null,
   "columns": [
    {
     "id": "loans.id",
     "name": "id",
     "type": {
      "name": "integer",
      "params": [],
      "array_dims": 0
     },
     "nullable": false,
     "primary_key": true,
     "unique": false,
     "auto_increment": true,
     "identity": null,
     "unsigned": false,
     "default": null,
     "checks": [
      {
       "id": "k-id",
       "name": null,
       "expression": "id > 0"
      }
     ],
     "comment": "Counts up"
    },
    {
     "id": "loans.member_id",
     "name": "member_id",
     "type": {
      "name": "integer",
      "params": [],
      "array_dims": 0
     },
     "nullable": true,
     "primary_key": false,
     "unique": false,
     "auto_increment": false,
     "identity": null,
     "unsigned": false,
     "default": null,
     "checks": [],
     "comment": ""
    },
    {
     "id": "loans.previous_loan_id",
     "name": "previous_loan_id",
     "type": {
      "name": "integer",
      "params": [],
      "array_dims": 0
     },
     "nullable": true,
     "primary_key": false,
     "unique": false,
     "auto_increment": false,
     "identity": null,
     "unsigned": false,
     "default": null,
     "checks": [],
     "comment": ""
    },
    {
     "id": "loans.shelf_room",
     "name": "shelf_room",
     "type": {
      "name": "text",
      "params": [],
      "array_dims": 0
     },
     "nullable": false,
     "primary_key": false,
     "unique": false,
     "auto_increment": false,
     "identity": null,
     "unsigned": false,
     "default": null,
     "checks": [],
     "comment": ""
    },
    {
     "id": "loans.shelf_number",
     "name": "shelf_number",
     "type": {
      "name": "int",
      "params": [],
      "array_dims": 0
     },
     "nullable": false,
     "primary_key": false,
     "unique": false,
     "auto_increment": false,
     "identity": null,
     "unsigned": false,
     "default": null,
     "checks": [],
     "comment": ""
    },
    {
     "id": "loans.code",
     "name": "code",
     "type": {
      "name": "varchar",
      "params": [
       40
      ],
      "array_dims": 0
     },
     "nullable": false,
     "primary_key": false,
     "unique": true,
     "auto_increment": false,
     "identity": null,
     "unsigned": false,
     "default": null,
     "checks": [],
     "comment": ""
    },
    {
     "id": "loans.status",
     "name": "status",
     "type": {
      "enum_id": "e-status",
      "array_dims": 0
     },
     "nullable": false,
     "primary_key": false,
     "unique": false,
     "auto_increment": false,
     "identity": null,
     "unsigned": false,
     "default": {
      "kind": "string",
      "value": "it's late"
     },
     "checks": [
      {
       "id": "k-status",
       "name": "status_filled",
       "expression": "status <> ''"
      }
     ],
     "comment": "Where the loan is\nin its life"
    },
    {
     "id": "loans.past",
     "name": "past",
     "type": {
      "enum_id": "e-status",
      "array_dims": 1
     },
     "nullable": true,
     "primary_key": false,
     "unique": false,
     "auto_increment": false,
     "identity": null,
     "unsigned": false,
     "default": null,
     "checks": [],
     "comment": ""
    },
    {
     "id": "loans.genres",
     "name": "genres",
     "type": {
      "name": "set",
      "params": [],
      "array_dims": 0,
      "values": [
       "novel",
       "poetry"
      ]
     },
     "nullable": true,
     "primary_key": false,
     "unique": false,
     "auto_increment": false,
     "identity": null,
     "unsigned": false,
     "default": null,
     "checks": [],
     "comment": ""
    },
    {
     "id": "loans.fee",
     "name": "fee",
     "type": {
      "name": "decimal",
      "params": [
       8,
       2
      ],
      "array_dims": 0
     },
     "nullable": false,
     "primary_key": false,
     "unique": false,
     "auto_increment": false,
     "identity": null,
     "unsigned": false,
     "default": {
      "kind": "number",
      "value": 0.5
     },
     "checks": [
      {
       "id": "k-fee-low",
       "name": null,
       "expression": "fee >= 0"
      },
      {
       "id": "k-fee-high",
       "name": null,
       "expression": "fee < 100"
      }
     ],
     "comment": ""
    },
    {
     "id": "loans.is_open",
     "name": "is_open",
     "type": {
      "name": "boolean",
      "params": [],
      "array_dims": 0
     },
     "nullable": false,
     "primary_key": false,
     "unique": false,
     "auto_increment": false,
     "identity": null,
     "unsigned": false,
     "default": {
      "kind": "boolean",
      "value": true
     },
     "checks": [],
     "comment": ""
    },
    {
     "id": "loans.returned_at",
     "name": "returned_at",
     "type": {
      "name": "datetime",
      "params": [],
      "array_dims": 0
     },
     "nullable": true,
     "primary_key": false,
     "unique": false,
     "auto_increment": false,
     "identity": null,
     "unsigned": false,
     "default": {
      "kind": "null"
     },
     "checks": [],
     "comment": ""
    },
    {
     "id": "loans.lent_at",
     "name": "lent_at",
     "type": {
      "name": "datetime",
      "params": [],
      "array_dims": 0
     },
     "nullable": false,
     "primary_key": false,
     "unique": false,
     "auto_increment": false,
     "identity": null,
     "unsigned": false,
     "default": {
      "kind": "expression",
      "value": "current_timestamp"
     },
     "checks": [],
     "comment": ""
    },
    {
     "id": "loans.token",
     "name": "token",
     "type": {
      "name": "text",
      "params": [],
      "array_dims": 0
     },
     "nullable": false,
     "primary_key": false,
     "unique": false,
     "auto_increment": false,
     "identity": null,
     "unsigned": false,
     "default": {
      "kind": "expression",
      "value": "lower(hex(randomblob(16)))"
     },
     "checks": [],
     "comment": ""
    }
   ],
   "indexes": [
    {
     "id": "i-by-date",
     "name": "by_date",
     "kind": "index",
     "method": null,
     "parts": [
      {
       "column_id": "loans.lent_at",
       "order": "desc"
      },
      {
       "column_id": "loans.code",
       "order": "asc",
       "length": 10
      }
     ],
     "comment": "Newest first\nthen by code"
    },
    {
     "id": "i-shelf",
     "name": "one_per_shelf",
     "kind": "unique",
     "method": null,
     "parts": [
      {
       "column_id": "loans.shelf_room",
       "order": "asc"
      },
      {
       "column_id": "loans.shelf_number",
       "order": "desc"
      }
     ],
     "comment": "One loan per place"
    },
    {
     "id": "i-code",
     "name": null,
     "kind": "unique",
     "method": null,
     "parts": [
      {
       "expression": "lower(code)",
       "order": "asc"
      }
     ],
     "comment": ""
    },
    {
     "id": "i-members",
     "name": "Members",
     "kind": "index",
     "method": null,
     "parts": [
      {
       "column_id": "loans.member_id",
       "order": "asc"
      }
     ],
     "comment": ""
    }
   ],
   "checks": [
    {
     "id": "k-loans",
     "name": "fee_when_open",
     "expression": "is_open OR fee > 0"
    },
    {
     "id": "k-self",
     "name": null,
     "expression": "previous_loan_id <> id"
    }
   ],
   "records": {
    "columns": [
     "loans.id",
     "loans.member_id",
     "loans.previous_loan_id",
     "loans.shelf_room",
     "loans.shelf_number",
     "loans.code",
     "loans.is_open",
     "loans.lent_at"
    ],
    "rows": [
     [
      1,
      1,
      2,
      "north",
      4,
      "a-1",
      true,
      {
       "expression": "datetime('now')"
      }
     ],
     [
      2,
      null,
      null,
      "north",
      5,
      "it's 2",
      false,
      "2026-12-23 10:00:00"
     ]
    ]
   }
  },
  {
   "id": "members",
   "schema_id": null,
   "name": "members",
   "alias": null,
   "comment": "",
   "color": null,
   "group_id": null,
   "columns": [
    {
     "id": "members.id",
     "name": "id",
     "type": {
      "name": "integer",
      "params": [],
      "array_dims": 0
     },
     "nullable": false,
     "primary_key": true,
     "unique": false,
     "auto_increment": false,
     "identity": null,
     "unsigned": false,
     "default": null,
     "checks": [],
     "comment": ""
    },
    {
     "id": "members.order",
     "name": "order",
     "type": {
      "name": "text",
      "params": [],
      "array_dims": 0
     },
     "nullable": false,
     "primary_key": false,
     "unique": false,
     "auto_increment": false,
     "identity": null,
     "unsigned": false,
     "default": null,
     "checks": [],
     "comment": ""
    },
    {
     "id": "members.tier",
     "name": "tier",
     "type": {
      "name": "enum",
      "params": [],
      "array_dims": 0,
      "values": [
       "basic",
       "it's gold"
      ]
     },
     "nullable": false,
     "primary_key": false,
     "unique": false,
     "auto_increment": false,
     "identity": null,
     "unsigned": false,
     "default": {
      "kind": "string",
      "value": "basic"
     },
     "checks": [],
     "comment": ""
    },
    {
     "id": "members.shape",
     "name": "shape",
     "type": {
      "name": "my-type",
      "params": [
       3,
       4
      ],
      "array_dims": 0
     },
     "nullable": true,
     "primary_key": false,
     "unique": false,
     "auto_increment": false,
     "identity": null,
     "unsigned": false,
     "default": null,
     "checks": [],
     "comment": ""
    },
    {
     "id": "members.choice",
     "name": "choice",
     "type": {
      "name": "set",
      "params": [],
      "array_dims": 0
     },
     "nullable": true,
     "primary_key": false,
     "unique": false,
     "auto_increment": false,
     "identity": null,
     "unsigned": false,
     "default": null,
     "checks": [],
     "comment": ""
    },
    {
     "id": "members.side",
     "name": "side",
     "type": {
      "name": "left",
      "params": [],
      "array_dims": 0
     },
     "nullable": true,
     "primary_key": false,
     "unique": false,
     "auto_increment": false,
     "identity": null,
     "unsigned": false,
     "default": null,
     "checks": [],
     "comment": ""
    },
    {
     "id": "members.embedding",
     "name": "embedding",
     "type": {
      "name": "vector",
      "params": [
       3,
       "float32"
      ],
      "array_dims": 0
     },
     "nullable": true,
     "primary_key": false,
     "unique": false,
     "auto_increment": false,
     "identity": null,
     "unsigned": false,
     "default": null,
     "checks": [],
     "comment": ""
    },
    {
     "id": "members.visits",
     "name": "visits",
     "type": {
      "name": "unsigned big int",
      "params": [],
      "array_dims": 0
     },
     "nullable": true,
     "primary_key": false,
     "unique": false,
     "auto_increment": false,
     "identity": null,
     "unsigned": true,
     "default": null,
     "checks": [],
     "comment": ""
    }
   ],
   "indexes": [
    {
     "id": "i-by-date-again",
     "name": "BY_DATE",
     "kind": "index",
     "method": null,
     "parts": [
      {
       "column_id": "members.order",
       "order": "asc"
      }
     ],
     "comment": ""
    },
    {
     "id": "i-pair",
     "name": null,
     "kind": "unique",
     "method": null,
     "parts": [
      {
       "column_id": "members.order",
       "order": "asc"
      },
      {
       "column_id": "members.tier",
       "order": "asc"
      }
     ],
     "comment": ""
    }
   ],
   "checks": [],
   "records": {
    "columns": [
     "members.id",
     "members.order"
    ],
    "rows": [
     [
      1,
      "first"
     ]
    ]
   }
  },
  {
   "id": "shelves",
   "schema_id": null,
   "name": "shelves",
   "alias": null,
   "comment": "",
   "color": null,
   "group_id": null,
   "columns": [
    {
     "id": "shelves.room",
     "name": "room",
     "type": {
      "name": "text",
      "params": [],
      "array_dims": 0
     },
     "nullable": false,
     "primary_key": true,
     "unique": false,
     "auto_increment": false,
     "identity": null,
     "unsigned": false,
     "default": null,
     "checks": [],
     "comment": ""
    },
    {
     "id": "shelves.number",
     "name": "number",
     "type": {
      "name": "int",
      "params": [],
      "array_dims": 0
     },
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
   "indexes": [
    {
     "id": "i-shelves-key",
     "name": "shelves_key",
     "kind": "primary",
     "method": null,
     "parts": [
      {
       "column_id": "shelves.room",
       "order": "asc"
      },
      {
       "column_id": "shelves.number",
       "order": "asc"
      }
     ],
     "comment": ""
    }
   ],
   "checks": [],
   "records": {
    "columns": [
     "shelves.room",
     "shelves.number"
    ],
    "rows": [
     [
      "north",
      4
     ],
     [
      "north",
      5
     ]
    ]
   }
  },
  {
   "id": "rooms",
   "schema_id": null,
   "name": "rooms",
   "alias": null,
   "comment": "",
   "color": null,
   "group_id": null,
   "columns": [
    {
     "id": "rooms.code",
     "name": "code",
     "type": {
      "name": "text",
      "params": [],
      "array_dims": 0
     },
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
   "records": {
    "columns": [
     "rooms.code"
    ],
    "rows": [
     [
      "north"
     ]
    ]
   }
  }
 ],
 "relationships": [
  {
   "id": "r-member",
   "name": "loan_member",
   "kind": "many_to_one",
   "from": {
    "table_id": "loans",
    "column_ids": [
     "loans.member_id"
    ]
   },
   "to": {
    "table_id": "members",
    "column_ids": [
     "members.id"
    ]
   },
   "from_optional": true,
   "to_optional": true,
   "on_delete": "set_null",
   "on_update": null,
   "color": null,
   "comment": ""
  },
  {
   "id": "r-previous",
   "name": null,
   "kind": "many_to_one",
   "from": {
    "table_id": "loans",
    "column_ids": [
     "loans.previous_loan_id"
    ]
   },
   "to": {
    "table_id": "loans",
    "column_ids": [
     "loans.id"
    ]
   },
   "from_optional": true,
   "to_optional": true,
   "on_delete": "set_default",
   "on_update": "no_action",
   "color": null,
   "comment": ""
  },
  {
   "id": "r-shelf",
   "name": null,
   "kind": "many_to_one",
   "from": {
    "table_id": "loans",
    "column_ids": [
     "loans.shelf_room",
     "loans.shelf_number"
    ]
   },
   "to": {
    "table_id": "shelves",
    "column_ids": [
     "shelves.room",
     "shelves.number"
    ]
   },
   "from_optional": true,
   "to_optional": true,
   "on_delete": "restrict",
   "on_update": "cascade",
   "color": null,
   "comment": ""
  },
  {
   "id": "r-room",
   "name": null,
   "kind": "many_to_one",
   "from": {
    "table_id": "shelves",
    "column_ids": [
     "shelves.room"
    ]
   },
   "to": {
    "table_id": "rooms",
    "column_ids": [
     "rooms.code"
    ]
   },
   "from_optional": true,
   "to_optional": true,
   "on_delete": null,
   "on_update": null,
   "color": null,
   "comment": ""
  },
  {
   "id": "r-visits",
   "name": null,
   "kind": "many_to_many",
   "from": {
    "table_id": "members",
    "column_ids": [
     "members.id"
    ]
   },
   "to": {
    "table_id": "rooms",
    "column_ids": [
     "rooms.code"
    ]
   },
   "from_optional": true,
   "to_optional": true,
   "on_delete": null,
   "on_update": null,
   "color": null,
   "comment": ""
  }
 ],
 "groups": [],
 "notes": []
}"#;

/// What the TypeScript `writeSql` writes for [`SQLITE_HARD_CASES_SCHEMA`] with every option on.
const SQLITE_HARD_CASES_SQL: &str = r#"-- Hard cases
-- SQL for sqlite, exported from DBTableSketch

PRAGMA foreign_keys = OFF;

BEGIN;

DROP TABLE IF EXISTS "rooms";
DROP TABLE IF EXISTS "shelves";
DROP TABLE IF EXISTS "members";
DROP TABLE IF EXISTS "loans";

-- Books on loan
-- and when they are due
CREATE TABLE "loans" (
  -- Counts up
  "id" INTEGER PRIMARY KEY AUTOINCREMENT CHECK (id > 0),
  "member_id" integer,
  "previous_loan_id" integer,
  "shelf_room" text NOT NULL,
  "shelf_number" int NOT NULL,
  "code" varchar(40) NOT NULL UNIQUE,
  -- Where the loan is
  -- in its life
  "status" text NOT NULL DEFAULT 'it''s late' CONSTRAINT "status_filled" CHECK (status <> '') CHECK ("status" IN ('out', 'it''s late')),
  "past" text,
  "genres" text,
  "fee" decimal(8, 2) NOT NULL DEFAULT 0.5 CHECK (fee >= 0) CHECK (fee < 100),
  "is_open" boolean NOT NULL DEFAULT TRUE,
  "returned_at" datetime DEFAULT NULL,
  "lent_at" datetime NOT NULL DEFAULT current_timestamp,
  "token" text NOT NULL DEFAULT (lower(hex(randomblob(16)))),
  CONSTRAINT "fee_when_open" CHECK (is_open OR fee > 0),
  CHECK (previous_loan_id <> id),
  -- One loan per place
  CONSTRAINT "one_per_shelf" UNIQUE ("shelf_room", "shelf_number" DESC),
  CONSTRAINT "loan_member" FOREIGN KEY ("member_id") REFERENCES "members" ("id") ON DELETE SET NULL,
  FOREIGN KEY ("previous_loan_id") REFERENCES "loans" ("id") ON DELETE SET DEFAULT ON UPDATE NO ACTION,
  FOREIGN KEY ("shelf_room", "shelf_number") REFERENCES "shelves" ("room", "number") ON DELETE RESTRICT ON UPDATE CASCADE
);
-- Newest first
-- then by code
CREATE INDEX "by_date" ON "loans" ("lent_at" DESC, "code");
CREATE UNIQUE INDEX "loans_expression_unique" ON "loans" ((lower(code)));
CREATE INDEX "Members_2" ON "loans" ("member_id");

CREATE TABLE "members" (
  "id" INTEGER PRIMARY KEY,
  "order" text NOT NULL,
  "tier" text NOT NULL DEFAULT 'basic' CHECK ("tier" IN ('basic', 'it''s gold')),
  "shape" "my-type"(3, 4),
  "choice" "set",
  "side" "left",
  "embedding" vector,
  "visits" unsigned big int,
  UNIQUE ("order", "tier")
);
CREATE INDEX "BY_DATE_2" ON "members" ("order");

CREATE TABLE "shelves" (
  "room" text NOT NULL,
  "number" int NOT NULL,
  CONSTRAINT "shelves_key" PRIMARY KEY ("room", "number"),
  FOREIGN KEY ("room") REFERENCES "rooms" ("code")
);

CREATE TABLE "rooms" (
  "code" text NOT NULL,
  PRIMARY KEY ("code")
);

INSERT INTO "loans" ("id", "member_id", "previous_loan_id", "shelf_room", "shelf_number", "code", "is_open", "lent_at") VALUES
  (1, 1, 2, 'north', 4, 'a-1', TRUE, datetime('now')),
  (2, NULL, NULL, 'north', 5, 'it''s 2', FALSE, '2026-12-23 10:00:00');

INSERT INTO "members" ("id", "order") VALUES
  (1, 'first');

INSERT INTO "shelves" ("room", "number") VALUES
  ('north', 4),
  ('north', 5);

INSERT INTO "rooms" ("code") VALUES
  ('north');

-- members and rooms are many-to-many: that needs a join table, so no foreign key is written

COMMIT;

PRAGMA foreign_keys = ON;
"#;

fn hard_cases() -> Value {
    let mut document: Value = serde_json::from_str(EMPTY_DIAGRAM_FILE).expect("the empty diagram");
    document["name"] = json!("Hard cases");
    document["dialect"] = json!("sqlite");
    document["schema"] = serde_json::from_str(SQLITE_HARD_CASES_SCHEMA).expect("the SQLite schema");
    document
}

fn written_sql(document: Value, options: SqlWriteOptions) -> String {
    let diagram: Diagram = serde_json::from_value(document).expect("a diagram");
    write_sql(&diagram, &SqliteDialect, options)
}

const NO_OPTIONS: SqlWriteOptions = SqlWriteOptions {
    include_records: false,
    include_drop_statements: false,
    include_comments: false,
    wrap_in_transaction: false,
};

// AC: DB-10.5
#[test]
fn every_object_gives_the_typescript_bytes() {
    let written = written_sql(
        hard_cases(),
        SqlWriteOptions {
            include_records: true,
            include_drop_statements: true,
            include_comments: true,
            wrap_in_transaction: true,
        },
    );
    assert_eq!(written, SQLITE_HARD_CASES_SQL);
    assert!(!written.contains("ALTER TABLE"));
}

// AC: DB-10.5
#[test]
fn without_comments_no_object_keeps_one() {
    let written = written_sql(hard_cases(), NO_OPTIONS);
    let comment_lines: Vec<&str> = written
        .lines()
        .filter(|line| line.trim_start().starts_with("--"))
        .collect();
    assert_eq!(
        comment_lines,
        [
            "-- Hard cases",
            "-- SQL for sqlite, exported from DBTableSketch",
            "-- members and rooms are many-to-many: that needs a join table, so no foreign key is written",
        ]
    );
    assert!(!written.contains("PRAGMA"));
}

// AC: DB-10.4
#[test]
fn a_key_is_integer_primary_key_and_counts_with_autoincrement() {
    for (type_name, params, is_counting, definition) in [
        (
            "integer",
            json!([]),
            true,
            "INTEGER PRIMARY KEY AUTOINCREMENT",
        ),
        (
            "bigint",
            json!([]),
            true,
            "INTEGER PRIMARY KEY AUTOINCREMENT",
        ),
        ("integer", json!([]), false, "INTEGER PRIMARY KEY"),
        ("bigint", json!([]), false, "bigint NOT NULL"),
        ("integer", json!([11]), false, "integer(11) NOT NULL"),
        ("text", json!([]), true, "text NOT NULL"),
    ] {
        let mut document = hard_cases();
        let key = &mut document["schema"]["tables"][0]["columns"][0];
        key["type"] = json!({ "name": type_name, "params": params, "array_dims": 0 });
        key["auto_increment"] = json!(is_counting);
        let written = written_sql(document, NO_OPTIONS);
        assert!(
            written.contains(&format!("\n  \"id\" {definition} CHECK (id > 0),\n")),
            "{type_name}: {written}"
        );
        assert_eq!(
            written.contains("PRIMARY KEY (\"id\")"),
            !definition.contains("PRIMARY KEY"),
            "{type_name}"
        );
    }
}

// AC: DB-10.5
#[test]
fn only_the_current_time_defaults_go_without_parentheses() {
    for (expression, written) in [
        ("CURRENT_TIMESTAMP", "CURRENT_TIMESTAMP"),
        ("current_date", "current_date"),
        ("current_timestamp()", "(current_timestamp())"),
        ("datetime('now')", "(datetime('now'))"),
    ] {
        let value = ColumnDefault::Expression {
            value: expression.to_string(),
        };
        assert_eq!(SqliteDialect.default_value(&value), written);
    }
}
