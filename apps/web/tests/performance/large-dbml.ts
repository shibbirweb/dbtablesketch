// The generated DBML text of CM-03.6, the same as in the core's own measurement
// (`crates/dbtablesketch-core/examples/dbml_speed.rs`).

/**
 * `tableCount` tables of 11 columns with indexes and a note each, two relationships per table, and a
 * group and a sticky note for every 20 tables: about 1.4 MB for 2,000.
 */
export function generateLargeDbml(tableCount: number): string {
  const blocks = ["Enum order_status {\n  pending\n  shipped [note: 'Sent']\n}\n\n"];
  for (let table = 0; table < tableCount; table++) {
    blocks.push(`// Records of kind ${table}
Table table_${table} [headercolor: #3b82f6] {
  id bigint [pk, increment, not null]
  parent_id bigint [null]
  owner_id bigint [not null]
  name varchar(255) [not null]
  email varchar(255) [unique, not null]
  status order_status [not null, default: 'pending']
  total decimal(10, 2) [default: 0, check: \`total >= 0\`]
  is_active boolean [default: true]
  details text [null]
  created_at timestamp [not null, default: \`now()\`]
  updated_at timestamp [null]

  Indexes {
    (owner_id, created_at) [unique]
    status [type: btree]
  }

  Note: 'Records of kind ${table}'
}

`);
  }
  for (let table = 0; table < tableCount; table++) {
    const parent = Math.floor(table / 2);
    const owner = (table * 7 + 1) % tableCount;
    blocks.push(
      `Ref: table_${table}.parent_id > table_${parent}.id [delete: cascade]\n`,
      `Ref table_${table}_owner: table_${table}.owner_id > table_${owner}.id\n`,
    );
  }
  for (let group = 0; group < tableCount / 20; group++) {
    const members = Array.from({ length: 20 }, (_, index) => `  table_${group * 20 + index}\n`);
    blocks.push(
      `\nTableGroup group_${group} [color: #16a34a] {\n${members.join("")}}\n`,
      `\nNote note_${group} {\n  'About group ${group}'\n}\n`,
    );
  }
  return blocks.join("");
}
