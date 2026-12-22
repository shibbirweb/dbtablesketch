//! SQL export checked against the TypeScript writer (`write-sql.ts`, `mysql-dialect.ts`,
//! `postgresql-dialect.ts`, `sql-exporter.ts`). The shared export fixtures cover PostgreSQL and
//! the MySQL import fixtures; the MySQL branches they miss (sample rows as `INSERT`, a long
//! generated index name, index methods, prefix lengths and comments, escaped NUL and Ctrl-Z,
//! defaults with and without parentheses) are checked here against the TypeScript output of the
//! same diagram, captured once with Bun.

use serde_json::{Value, json};

use super::{
    MariaDbDialect, MySqlDialect, PostgreSqlDialect, SqlDialect, SqlWriteOptions, write_sql,
};
use crate::Core;
use crate::core::tests::FixedEnvironment;
use crate::model::{ColumnDefault, Diagram};
use crate::protocol::Bytes;

/// The empty diagram fixture (MySQL), whose schema the tests replace.
const EMPTY_DIAGRAM_FILE: &str =
    include_str!("../../../../../packages/file-format/fixtures/valid/empty.dbts.json");

/// A MySQL schema with a long-named table that has every kind of column, default, index and
/// record value, and a table in a schema with a named composite primary key; a named many-to-one
/// relationship, a many-to-many one and one to a missing table.
const MYSQL_SCHEMA: &str = r#"{
 "schemas": [
  {
   "id": "s-sales",
   "name": "sales",
   "comment": ""
  }
 ],
 "enums": [
  {
   "id": "e-status",
   "schema_id": "s-sales",
   "name": "status",
   "values": [
    {
     "name": "a",
     "comment": ""
    },
    {
     "name": "b'c",
     "comment": ""
    }
   ],
   "comment": ""
  }
 ],
 "tables": [
  {
   "id": "t-items",
   "schema_id": null,
   "name": "customer_account_identifier_shipping_items",
   "alias": null,
   "comment": "Items' table",
   "color": null,
   "group_id": null,
   "columns": [
    {
     "id": "c-id",
     "name": "id",
     "type": {
      "name": "int",
      "params": [],
      "array_dims": 0
     },
     "nullable": false,
     "primary_key": true,
     "unique": false,
     "auto_increment": true,
     "identity": null,
     "unsigned": true,
     "default": {
      "kind": "number",
      "value": 5
     },
     "checks": [],
     "comment": ""
    },
    {
     "id": "c-name",
     "name": "name",
     "type": {
      "name": "varchar",
      "params": [
       120
      ],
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
     "comment": "Name's \\ text\u0000 and \u001a"
    },
    {
     "id": "c-tags",
     "name": "tags",
     "type": {
      "name": "int",
      "params": [],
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
     "id": "c-status",
     "name": "status",
     "type": {
      "enum_id": "e-status",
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
     "id": "c-created",
     "name": "created",
     "type": {
      "name": "datetime",
      "params": [
       3
      ],
      "array_dims": 0
     },
     "nullable": true,
     "primary_key": false,
     "unique": false,
     "auto_increment": false,
     "identity": null,
     "unsigned": false,
     "default": {
      "kind": "expression",
      "value": "CURRENT_TIMESTAMP(3)"
     },
     "checks": [],
     "comment": ""
    },
    {
     "id": "c-updated",
     "name": "updated",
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
      "kind": "expression",
      "value": "now() + interval 1 day"
     },
     "checks": [],
     "comment": ""
    },
    {
     "id": "c-price",
     "name": "price",
     "type": {
      "name": "decimal",
      "params": [
       10,
       2
      ],
      "array_dims": 0
     },
     "nullable": true,
     "primary_key": false,
     "unique": false,
     "auto_increment": false,
     "identity": null,
     "unsigned": false,
     "default": {
      "kind": "number",
      "value": 1e+21
     },
     "checks": [],
     "comment": ""
    },
    {
     "id": "c-ratio",
     "name": "ratio",
     "type": {
      "name": "double",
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
      "kind": "number",
      "value": 0.5
     },
     "checks": [],
     "comment": ""
    },
    {
     "id": "c-flag",
     "name": "flag",
     "type": {
      "name": "boolean",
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
      "kind": "boolean",
      "value": true
     },
     "checks": [],
     "comment": ""
    },
    {
     "id": "c-nothing",
     "name": "nothing",
     "type": {
      "name": "text",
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
     "id": "c-code",
     "name": "code",
     "type": {
      "name": "char",
      "params": [
       4
      ],
      "array_dims": 0
     },
     "nullable": true,
     "primary_key": false,
     "unique": true,
     "auto_increment": false,
     "identity": null,
     "unsigned": false,
     "default": null,
     "checks": [
      {
       "id": "k-code",
       "name": "code_check",
       "expression": "length(code) = 4"
      }
     ],
     "comment": ""
    },
    {
     "id": "c-mood",
     "name": "mood",
     "type": {
      "name": "enum",
      "params": [],
      "array_dims": 0,
      "values": [
       "happy",
       "it's sad"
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
     "id": "c-sizes",
     "name": "sizes",
     "type": {
      "name": "set",
      "params": [],
      "array_dims": 0,
      "values": [
       "s",
       "m"
      ]
     },
     "nullable": true,
     "primary_key": false,
     "unique": false,
     "auto_increment": false,
     "identity": null,
     "unsigned": false,
     "default": {
      "kind": "string",
      "value": "s"
     },
     "checks": [],
     "comment": ""
    }
   ],
   "indexes": [
    {
     "id": "i-long",
     "name": null,
     "kind": "index",
     "method": null,
     "comment": "",
     "parts": [
      {
       "column_id": "c-name",
       "order": "asc"
      },
      {
       "column_id": "c-tags",
       "order": "asc"
      },
      {
       "column_id": "c-status",
       "order": "asc"
      },
      {
       "column_id": "c-created",
       "order": "asc"
      }
     ]
    },
    {
     "id": "i-fulltext",
     "name": "ft",
     "kind": "index",
     "method": "FULLTEXT",
     "comment": "",
     "parts": [
      {
       "column_id": "c-name",
       "order": "asc"
      }
     ]
    },
    {
     "id": "i-hash",
     "name": "by`code",
     "kind": "unique",
     "method": "hash",
     "comment": "Fast lookup",
     "parts": [
      {
       "column_id": "c-code",
       "order": "desc",
       "length": 2
      },
      {
       "column_id": "c-gone",
       "order": "asc"
      }
     ]
    },
    {
     "id": "i-expression",
     "name": null,
     "kind": "index",
     "method": "btree",
     "comment": "",
     "parts": [
      {
       "expression": "lower(name)",
       "order": "desc"
      }
     ]
    },
    {
     "id": "i-gin",
     "name": "other",
     "kind": "index",
     "method": "gin",
     "comment": "",
     "parts": [
      {
       "column_id": "c-tags",
       "order": "asc"
      }
     ]
    }
   ],
   "checks": [
    {
     "id": "k-price",
     "name": null,
     "expression": "price >= 0"
    }
   ],
   "records": {
    "columns": [
     "c-id",
     "c-name",
     "c-flag",
     "c-nothing",
     "c-created"
    ],
    "rows": [
     [
      1,
      "it's",
      true,
      null,
      {
       "expression": "now()"
      }
     ],
     [
      2.5,
      "b\\c",
      false,
      null,
      {
       "expression": "now()"
      }
     ]
    ]
   }
  },
  {
   "id": "t-orders",
   "schema_id": "s-sales",
   "name": "orders",
   "alias": null,
   "comment": "",
   "color": null,
   "group_id": null,
   "columns": [
    {
     "id": "c-orders-a",
     "name": "a",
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
     "id": "c-orders-b",
     "name": "b",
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
     "id": "c-orders-item",
     "name": "item_id",
     "type": {
      "name": "int",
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
     "comment": "Which item"
    }
   ],
   "indexes": [
    {
     "id": "i-pk",
     "name": "orders_pk",
     "kind": "primary",
     "method": null,
     "comment": "",
     "parts": [
      {
       "column_id": "c-orders-a",
       "order": "asc"
      },
      {
       "column_id": "c-orders-b",
       "order": "asc"
      }
     ]
    }
   ],
   "checks": [],
   "records": {
    "columns": [
     "c-orders-a"
    ],
    "rows": []
   }
  }
 ],
 "relationships": [
  {
   "id": "r-1",
   "name": "orders_item_fk",
   "kind": "many_to_one",
   "from": {
    "table_id": "t-orders",
    "column_ids": [
     "c-orders-item"
    ]
   },
   "to": {
    "table_id": "t-items",
    "column_ids": [
     "c-id"
    ]
   },
   "from_optional": false,
   "to_optional": false,
   "on_delete": "set_null",
   "on_update": "no_action",
   "color": null,
   "comment": ""
  },
  {
   "id": "r-2",
   "name": null,
   "kind": "many_to_many",
   "from": {
    "table_id": "t-orders",
    "column_ids": [
     "c-orders-a"
    ]
   },
   "to": {
    "table_id": "t-items",
    "column_ids": [
     "c-id"
    ]
   },
   "from_optional": false,
   "to_optional": false,
   "on_delete": null,
   "on_update": null,
   "color": null,
   "comment": ""
  },
  {
   "id": "r-3",
   "name": null,
   "kind": "one_to_one",
   "from": {
    "table_id": "t-orders",
    "column_ids": [
     "c-orders-a"
    ]
   },
   "to": {
    "table_id": "t-gone",
    "column_ids": [
     "c-id"
    ]
   },
   "from_optional": false,
   "to_optional": false,
   "on_delete": null,
   "on_update": null,
   "color": null,
   "comment": ""
  }
 ],
 "groups": []
}"#;

/// What the TypeScript `writeSql` writes for [`MYSQL_SCHEMA`] with records, drop statements and
/// comments on.
const MYSQL_EVERY_OPTION_SQL: &str = r#"-- Untitled
-- SQL for mysql, exported from DBTableSketch

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS `orders`, `customer_account_identifier_shipping_items`;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE `customer_account_identifier_shipping_items` (
  `id` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` varchar(120) NOT NULL COMMENT 'Name''s \\ text\0 and \Z',
  `tags` json,
  `status` enum('a', 'b''c'),
  `created` datetime(3) DEFAULT CURRENT_TIMESTAMP(3),
  `updated` datetime DEFAULT (now() + interval 1 day),
  `price` decimal(10, 2) DEFAULT 1e+21,
  `ratio` double DEFAULT 0.5,
  `flag` boolean DEFAULT TRUE,
  `nothing` text DEFAULT NULL,
  `code` char(4) UNIQUE CONSTRAINT `code_check` CHECK (length(code) = 4),
  `mood` enum('happy', 'it''s sad'),
  `sizes` set('s', 'm') DEFAULT 's',
  PRIMARY KEY (`id`),
  CHECK (price >= 0),
  KEY `customer_account_identifier_shipping_items_name_tags_st_465faed4` (`name`, `tags`, `status`, `created`),
  FULLTEXT KEY `ft` (`name`),
  UNIQUE KEY `by``code` (`code`(2) DESC, `c-gone`) USING HASH COMMENT 'Fast lookup',
  KEY `customer_account_identifier_shipping_items_expression_index` ((lower(name)) DESC) USING BTREE,
  KEY `other` (`tags`)
) COMMENT='Items'' table';

CREATE TABLE `orders` (
  `a` int NOT NULL,
  `b` int NOT NULL,
  `item_id` int UNSIGNED COMMENT 'Which item',
  PRIMARY KEY (`a`, `b`)
);

INSERT INTO `customer_account_identifier_shipping_items` (`id`, `name`, `flag`, `nothing`, `created`) VALUES
  (1, 'it''s', TRUE, NULL, now()),
  (2.5, 'b\\c', FALSE, NULL, now());

ALTER TABLE `orders` ADD CONSTRAINT `orders_item_fk` FOREIGN KEY (`item_id`) REFERENCES `customer_account_identifier_shipping_items` (`id`) ON DELETE SET NULL ON UPDATE NO ACTION;
-- orders and customer_account_identifier_shipping_items are many-to-many: that needs a join table, so no foreign key is written
"#;

/// What the TypeScript `writeSql` writes for [`MYSQL_SCHEMA`] with comments off.
const MYSQL_WITHOUT_COMMENTS_SQL: &str = r#"-- Untitled
-- SQL for mysql, exported from DBTableSketch

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS `orders`, `customer_account_identifier_shipping_items`;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE `customer_account_identifier_shipping_items` (
  `id` int UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` varchar(120) NOT NULL,
  `tags` json,
  `status` enum('a', 'b''c'),
  `created` datetime(3) DEFAULT CURRENT_TIMESTAMP(3),
  `updated` datetime DEFAULT (now() + interval 1 day),
  `price` decimal(10, 2) DEFAULT 1e+21,
  `ratio` double DEFAULT 0.5,
  `flag` boolean DEFAULT TRUE,
  `nothing` text DEFAULT NULL,
  `code` char(4) UNIQUE CONSTRAINT `code_check` CHECK (length(code) = 4),
  `mood` enum('happy', 'it''s sad'),
  `sizes` set('s', 'm') DEFAULT 's',
  PRIMARY KEY (`id`),
  CHECK (price >= 0),
  KEY `customer_account_identifier_shipping_items_name_tags_st_465faed4` (`name`, `tags`, `status`, `created`),
  FULLTEXT KEY `ft` (`name`),
  UNIQUE KEY `by``code` (`code`(2) DESC, `c-gone`) USING HASH COMMENT 'Fast lookup',
  KEY `customer_account_identifier_shipping_items_expression_index` ((lower(name)) DESC) USING BTREE,
  KEY `other` (`tags`)
);

CREATE TABLE `orders` (
  `a` int NOT NULL,
  `b` int NOT NULL,
  `item_id` int UNSIGNED,
  PRIMARY KEY (`a`, `b`)
);

INSERT INTO `customer_account_identifier_shipping_items` (`id`, `name`, `flag`, `nothing`, `created`) VALUES
  (1, 'it''s', TRUE, NULL, now()),
  (2.5, 'b\\c', FALSE, NULL, now());

ALTER TABLE `orders` ADD CONSTRAINT `orders_item_fk` FOREIGN KEY (`item_id`) REFERENCES `customer_account_identifier_shipping_items` (`id`) ON DELETE SET NULL ON UPDATE NO ACTION;
-- orders and customer_account_identifier_shipping_items are many-to-many: that needs a join table, so no foreign key is written
"#;

/// The schema of `mariadb-hard-cases.ts`: a `uuid()` default, column checks beside a comment, with
/// a name and in pairs, an index on an expression and a sample row.
const MARIADB_HARD_CASES_SCHEMA: &str = r#"{
 "schemas": [],
 "enums": [],
 "tables": [
  {
   "id": "t-visits",
   "schema_id": null,
   "name": "visits",
   "alias": null,
   "comment": "",
   "color": null,
   "group_id": null,
   "columns": [
    {
     "id": "c-id",
     "name": "id",
     "type": {
      "name": "uuid",
      "params": [],
      "array_dims": 0
     },
     "nullable": false,
     "primary_key": true,
     "unique": false,
     "auto_increment": false,
     "identity": null,
     "unsigned": false,
     "default": {
      "kind": "expression",
      "value": "uuid()"
     },
     "checks": [],
     "comment": ""
    },
    {
     "id": "c-address",
     "name": "address",
     "type": {
      "name": "inet6",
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
     "id": "c-rating",
     "name": "rating",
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
     "checks": [
      {
       "id": "k-rating",
       "name": null,
       "expression": "rating between 1 and 5"
      }
     ],
     "comment": "One to five"
    },
    {
     "id": "c-pages",
     "name": "pages",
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
     "checks": [
      {
       "id": "k-pages",
       "name": "pages_positive",
       "expression": "pages > 0"
      }
     ],
     "comment": "Pages seen"
    },
    {
     "id": "c-seconds",
     "name": "seconds",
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
     "checks": [
      {
       "id": "k-seconds-low",
       "name": null,
       "expression": "seconds >= 0"
      },
      {
       "id": "k-seconds-high",
       "name": "seconds_in_a_day",
       "expression": "seconds < 86400"
      }
     ],
     "comment": ""
    },
    {
     "id": "c-label",
     "name": "label",
     "type": {
      "name": "varchar",
      "params": [
       40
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
      "kind": "expression",
      "value": "concat('a', 'b')"
     },
     "checks": [],
     "comment": ""
    }
   ],
   "indexes": [
    {
     "id": "i-label-lower",
     "name": "visits_label\nlower",
     "kind": "index",
     "method": null,
     "parts": [
      {
       "expression": "lower(label)",
       "order": "asc"
      }
     ],
     "comment": ""
    },
    {
     "id": "i-address",
     "name": null,
     "kind": "index",
     "method": null,
     "parts": [
      {
       "column_id": "c-address",
       "order": "asc"
      }
     ],
     "comment": ""
    }
   ],
   "checks": [
    {
     "id": "k-visits",
     "name": null,
     "expression": "pages <= seconds"
    }
   ],
   "records": {
    "columns": [
     "c-address",
     "c-rating",
     "c-pages",
     "c-seconds"
    ],
    "rows": [
     [
      "::1",
      5,
      2,
      60
     ]
    ]
   }
  }
 ],
 "relationships": [],
 "groups": [],
 "notes": []
}"#;

/// What the TypeScript `writeSql` writes for [`MARIADB_HARD_CASES_SCHEMA`] with records, drop
/// statements and comments on.
const MARIADB_HARD_CASES_SQL: &str = r#"-- Hard cases
-- SQL for mariadb, exported from DBTableSketch

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS `visits`;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE `visits` (
  `id` uuid NOT NULL DEFAULT uuid(),
  `address` inet6 NOT NULL,
  `rating` int NOT NULL COMMENT 'One to five' CHECK (rating between 1 and 5),
  `pages` int NOT NULL COMMENT 'Pages seen',
  `seconds` int NOT NULL,
  `label` varchar(40) NOT NULL DEFAULT (concat('a', 'b')),
  PRIMARY KEY (`id`),
  CONSTRAINT `pages_positive` CHECK (pages > 0),
  CHECK (seconds >= 0),
  CONSTRAINT `seconds_in_a_day` CHECK (seconds < 86400),
  CHECK (pages <= seconds),
  KEY `visits_address_index` (`address`)
);
-- Index visits_label lower on visits is on an expression, which MariaDB does not index, so it is not written

INSERT INTO `visits` (`address`, `rating`, `pages`, `seconds`) VALUES
  ('::1', 5, 2, 60);
"#;

fn mysql_diagram() -> Diagram {
    let mut document: Value = serde_json::from_str(EMPTY_DIAGRAM_FILE).expect("the empty diagram");
    let mut schema: Value = serde_json::from_str(MYSQL_SCHEMA).expect("the MySQL schema");
    schema["notes"] = json!([]);
    document["schema"] = schema;
    serde_json::from_value(document).expect("a diagram")
}

const EVERY_OPTION_BUT_A_TRANSACTION: SqlWriteOptions = SqlWriteOptions {
    include_records: true,
    include_drop_statements: true,
    include_comments: true,
    wrap_in_transaction: false,
};

// AC: CR-03.7
#[test]
fn mysql_sql_gives_the_typescript_bytes_with_records_drops_and_comments() {
    let written = write_sql(
        &mysql_diagram(),
        &MySqlDialect,
        EVERY_OPTION_BUT_A_TRANSACTION,
    );
    assert_eq!(written, MYSQL_EVERY_OPTION_SQL);
}

// AC: CR-03.7
#[test]
fn mysql_sql_without_comments_gives_the_typescript_bytes() {
    let options = SqlWriteOptions {
        include_comments: false,
        ..EVERY_OPTION_BUT_A_TRANSACTION
    };
    let written = write_sql(&mysql_diagram(), &MySqlDialect, options);
    assert_eq!(written, MYSQL_WITHOUT_COMMENTS_SQL);
}

// AC: DB-11.2
#[test]
fn mariadb_checks_and_indexes_give_the_typescript_bytes() {
    let mut document: Value = serde_json::from_str(EMPTY_DIAGRAM_FILE).expect("the empty diagram");
    document["name"] = json!("Hard cases");
    document["dialect"] = json!("mariadb");
    document["schema"] =
        serde_json::from_str(MARIADB_HARD_CASES_SCHEMA).expect("the MariaDB schema");
    let diagram: Diagram = serde_json::from_value(document).expect("a diagram");
    let written = write_sql(&diagram, &MariaDbDialect, EVERY_OPTION_BUT_A_TRANSACTION);
    assert_eq!(written, MARIADB_HARD_CASES_SQL);
}

// AC: DB-11.2
#[test]
fn mariadb_writes_uuid_defaults_without_parentheses() {
    // The TypeScript `mariadbDialect.defaultValue` gives these, captured with Bun.
    for (expression, written) in [
        ("uuid()", "uuid()"),
        ("UUID()", "UUID()"),
        ("uuid_v7()", "uuid_v7()"),
        ("uuid(1)", "(uuid(1))"),
        ("current_timestamp(3)", "current_timestamp(3)"),
        ("curdate()", "(curdate())"),
    ] {
        let value = ColumnDefault::Expression {
            value: expression.to_string(),
        };
        assert_eq!(
            MariaDbDialect.default_value(&value),
            written,
            "{expression}"
        );
    }
}

#[test]
fn mysql_writes_only_the_listed_expressions_without_parentheses() {
    // The TypeScript `mysqlDialect.defaultValue` gives these, captured with Bun.
    for (expression, written) in [
        ("now", "now"),
        ("NOW()", "NOW()"),
        ("Current_Time(6)", "Current_Time(6)"),
        ("current_timestamp(x)", "(current_timestamp(x))"),
        ("nowx", "(nowx)"),
        ("localtimestamp()", "localtimestamp()"),
        ("now() ", "(now() )"),
        ("CURRENT_DATE", "CURRENT_DATE"),
    ] {
        let value = ColumnDefault::Expression {
            value: expression.to_string(),
        };
        assert_eq!(MySqlDialect.default_value(&value), written, "{expression}");
    }
}

#[test]
fn postgresql_quotes_reserved_words_and_names_that_are_not_plain() {
    // The TypeScript `postgresqlDialect.quoteName` gives these, captured with Bun.
    for (name, quoted) in [
        ("user", "\"user\""),
        ("a$b", "a$b"),
        ("_x1", "_x1"),
        ("Mixed", "\"Mixed\""),
        ("with\"quote", "\"with\"\"quote\""),
        ("1st", "\"1st\""),
        ("where", "\"where\""),
        ("plain", "plain"),
    ] {
        assert_eq!(PostgreSqlDialect.quote_name(name), quoted, "{name}");
    }
}

/// A core with a new, empty diagram in `dialect`.
fn core_with_new_diagram(dialect: &str) -> (Core, FixedEnvironment) {
    let mut core = Core::new("9.9.9");
    let mut environment = FixedEnvironment::new();
    let request = json!({
        "v": 1, "id": 1, "type": "new", "payload": { "name": "Shop: Q4", "dialect": dialect },
    });
    let messages = core.handle_message(&request, &mut environment);
    assert_eq!(messages.last().expect("a response")["ok"], json!(true));
    (core, environment)
}

fn export_sql(core: &mut Core, environment: &mut FixedEnvironment, options: Value) -> Value {
    let request = json!({
        "v": 1, "id": 2, "type": "export",
        "payload": { "format": "sql", "scope": "all", "options": options },
    });
    core.handle_message(&request, environment)
        .last()
        .cloned()
        .expect("a response")
}

#[test]
fn sql_export_names_the_file_after_the_diagram_and_wraps_postgresql_in_a_transaction() {
    let (mut core, mut environment) = core_with_new_diagram("postgresql");
    let response = export_sql(
        &mut core,
        &mut environment,
        json!({ "wrap_in_transaction": true, "include_records": null }),
    );
    assert_eq!(response["ok"], json!(true), "{response}");
    assert_eq!(response["result"]["filename"], json!("Shop- Q4.sql"));
    assert_eq!(response["result"]["mime"], json!("application/sql"));
    let bytes = Bytes::from_json(&response["result"]["bytes"]).expect("the export's bytes");
    assert_eq!(
        String::from_utf8(bytes.0).expect("UTF-8"),
        "-- Shop: Q4\n-- SQL for postgresql, exported from DBTableSketch\n\nBEGIN;\n\nCOMMIT;\n"
    );
}

#[test]
fn an_sql_option_that_is_not_a_boolean_is_an_invalid_request() {
    let (mut core, mut environment) = core_with_new_diagram("postgresql");
    for name in [
        "include_records",
        "include_drop_statements",
        "include_comments",
        "wrap_in_transaction",
    ] {
        let response = export_sql(&mut core, &mut environment, json!({ name: "yes" }));
        assert_eq!(
            response["error"],
            json!({
                "code": "invalid_request",
                "message": format!("{name} must be true or false"),
            }),
            "{name}"
        );
    }
}

#[test]
fn a_dialect_without_an_sql_dialect_is_unsupported() {
    let (mut core, mut environment) = core_with_new_diagram("sqlserver");
    let response = export_sql(&mut core, &mut environment, json!({}));
    assert_eq!(
        response["error"],
        json!({
            "code": "unsupported",
            "message": "SQL export writes MySQL, MariaDB, PostgreSQL and SQLite for now, not sqlserver",
            "details": { "dialect": "sqlserver" },
        })
    );
}

#[test]
fn mysql_and_mariadb_refuse_a_transaction() {
    for (dialect, display_name) in [("mysql", "MySQL"), ("mariadb", "MariaDB")] {
        let (mut core, mut environment) = core_with_new_diagram(dialect);
        let response = export_sql(
            &mut core,
            &mut environment,
            json!({ "wrap_in_transaction": true }),
        );
        assert_eq!(
            response["error"],
            json!({
                "code": "invalid_request",
                "message": format!("{display_name} cannot run DDL inside a transaction"),
            }),
            "{dialect}"
        );
    }
}
