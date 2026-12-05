import { describe, expect, test } from "vitest";

import type { Diagram, Table } from "@dbtablesketch/core-protocol";

import { documentFromSample } from "./preview-document.ts";
import { previewObjectsFromDocument } from "./preview-objects.ts";
import { onlineShopSample } from "./sample-schema.ts";

const giftCards: Table = {
  id: "gift_cards",
  schema_id: null,
  name: "gift_cards",
  alias: null,
  comment: "Prepaid cards",
  color: "#0d9488",
  group_id: null,
  columns: [
    {
      id: "gift_cards.id",
      name: "id",
      type: { name: "integer", params: [], array_dims: 0 },
      nullable: false,
      primary_key: true,
      unique: false,
      auto_increment: true,
      identity: null,
      unsigned: false,
      default: null,
      checks: [],
      comment: "",
    },
    {
      id: "gift_cards.code",
      name: "code",
      type: { name: "varchar", params: [20], array_dims: 0 },
      nullable: false,
      primary_key: false,
      unique: true,
      auto_increment: false,
      identity: null,
      unsigned: false,
      default: null,
      checks: [],
      comment: "Printed on the card",
    },
    {
      id: "gift_cards.balance",
      name: "balance",
      type: { name: "numeric", params: [10, 2], array_dims: 0 },
      nullable: true,
      primary_key: false,
      unique: false,
      auto_increment: false,
      identity: null,
      unsigned: false,
      default: { kind: "number", value: 0 },
      checks: [],
      comment: "",
    },
    {
      id: "gift_cards.state",
      name: "state",
      type: { name: "varchar", params: [10], array_dims: 0 },
      nullable: false,
      primary_key: false,
      unique: false,
      auto_increment: false,
      identity: null,
      unsigned: false,
      default: { kind: "string", value: "active" },
      checks: [],
      comment: "",
    },
    {
      id: "gift_cards.tags",
      name: "tags",
      type: { name: "text", params: [], array_dims: 1 },
      nullable: true,
      primary_key: false,
      unique: false,
      auto_increment: false,
      identity: null,
      unsigned: false,
      default: null,
      checks: [],
      comment: "",
    },
  ],
  indexes: [
    {
      id: "gift_cards.state_index",
      name: null,
      kind: "index",
      method: null,
      parts: [{ column_id: "gift_cards.state", order: "asc" }],
      comment: "",
    },
    {
      id: "gift_cards.code_balance",
      name: null,
      kind: "unique",
      method: null,
      parts: [
        { column_id: "gift_cards.code", order: "asc" },
        { column_id: "gift_cards.balance", order: "asc" },
      ],
      comment: "",
    },
    {
      id: "gift_cards.lower_code",
      name: null,
      kind: "index",
      method: null,
      parts: [{ expression: "lower(code)", order: "asc" }],
      comment: "",
    },
  ],
  checks: [],
  records: null,
};

function documentWith(tables: Table[]): Diagram {
  const document = documentFromSample(
    { dialect: "postgresql", tables: [], relationships: [], groups: [], notes: [], enums: [] },
    { id: "design-preview", name: "Design preview" },
  );
  document.schema.tables = tables;
  document.layout.tables["gift_cards"] = {
    x: 40,
    y: 60,
    width: 260,
    collapsed: false,
    locked: true,
  };
  return document;
}

describe("design preview objects from a document", () => {
  test("IM-05.1 imported tables come back as preview tables with their columns, keys, defaults, comments and indexes", () => {
    const imported = previewObjectsFromDocument(documentWith([giftCards]), ["gift_cards"]);

    expect(imported.tables).toEqual([
      {
        id: "gift_cards",
        name: "gift_cards",
        color: "teal",
        comment: "Prepaid cards",
        x: 40,
        y: 60,
        width: 260,
        isLocked: true,
        columns: [
          {
            id: "gift_cards.id",
            name: "id",
            type: "integer",
            keyType: "primary",
            isNullable: false,
            isAutoIncrement: true,
          },
          {
            id: "gift_cards.code",
            name: "code",
            type: "varchar(20)",
            keyType: "unique",
            isNullable: false,
            comment: "Printed on the card",
          },
          {
            id: "gift_cards.balance",
            name: "balance",
            type: "numeric(10, 2)",
            keyType: "none",
            isNullable: true,
            defaultValue: "0",
          },
          {
            id: "gift_cards.state",
            name: "state",
            type: "varchar(10)",
            keyType: "index",
            isNullable: false,
            defaultValue: "'active'",
          },
          {
            id: "gift_cards.tags",
            name: "tags",
            type: "text[]",
            keyType: "none",
            isNullable: true,
          },
        ],
        indexes: [
          {
            id: "gift_cards.code_balance",
            columnIds: ["gift_cards.code", "gift_cards.balance"],
            isUnique: true,
          },
        ],
      },
    ]);
    expect(imported.relationships).toEqual([]);
  });

  test("objects whose ids are not listed are left out", () => {
    const imported = previewObjectsFromDocument(documentWith([giftCards]), []);

    expect(imported.tables).toEqual([]);
  });

  test("relationships, enums, groups and notes come back as preview objects", () => {
    const sample = onlineShopSample();
    const document = documentFromSample(sample, { id: "design-preview", name: "Design preview" });
    const allIds = [
      ...document.schema.tables,
      ...document.schema.relationships,
      ...document.schema.enums,
      ...document.schema.groups,
      ...document.schema.notes,
    ].map((object) => object.id);

    const imported = previewObjectsFromDocument(document, allIds);

    expect(imported.relationships).toEqual(sample.relationships);
    expect(imported.enums).toEqual(sample.enums);
    expect(imported.groups).toEqual(sample.groups);
    expect(imported.notes).toEqual(sample.notes);
    expect(imported.tables).toEqual(sample.tables);
  });
});
