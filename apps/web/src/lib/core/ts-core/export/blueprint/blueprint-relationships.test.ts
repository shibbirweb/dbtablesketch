// The foreign keys and relationships of the Laravel Blueprint drafts (EX-04.3), each checked by hand
// against what Blueprint 2.13.0 makes of the words.
import type { Column, Diagram, Relationship } from "@dbtablesketch/core-protocol";
import { blogDiagram } from "@dbtablesketch/core-protocol/conformance";
import { expect, test } from "vitest";

import { laravelDialectFor } from "../laravel/laravel-column-types";
import { columnOf, relationshipOf, tableOf, typeOf } from "../sqlite-hard-cases";
import { blueprintDraft } from "./blueprint-exporter";

/** The columns of each table by name, and the keys as `orders.user_id > users.id`. */
type Case = {
  dialect?: "mysql" | "postgresql" | "sqlite";
  type?: string;
  tables: Record<string, string[]>;
  keys: (string | [key: string, settings: Partial<Relationship>])[];
  columns?: Record<string, Partial<Column>>;
};

/** The lines of the draft without their indent, and the omissions as `table: what`. */
function draftOf({ dialect = "mysql", type = "bigint", tables, keys, columns = {} }: Case) {
  const diagram = blogDiagram();
  const document: Diagram = {
    ...diagram,
    dialect,
    schema: {
      ...diagram.schema,
      schemas: [],
      enums: [],
      groups: [],
      notes: [],
      tables: Object.entries(tables).map(([tableName, columnNames]) =>
        tableOf(tableName, {
          columns: columnNames.map((name, place) =>
            columnOf(`${tableName}.${name}`, typeOf(type), {
              name,
              primary_key: place === 0,
              ...columns[`${tableName}.${name}`],
            }),
          ),
        }),
      ),
      relationships: keys.map((entry) => {
        const [key, settings] = typeof entry === "string" ? [entry, {}] : entry;
        const [from = "", to = ""] = key.split(" > ");
        return relationshipOf(key, from.split("+"), to.split("+"), settings);
      }),
    },
  };
  const { text, omissions } = blueprintDraft(document, laravelDialectFor(dialect)!);
  const models = text.slice(text.indexOf("\nmodels:"));
  return {
    lines: models.split("\n").map((line) => line.trim()),
    omissions: omissions.map(({ subject, what }) => `${subject}: ${what}`),
  };
}

test("EX-04.3 a key is on its column with its actions, and in both models", () => {
  const { lines, omissions } = draftOf({
    tables: { users: ["id"], orders: ["id", "user_id"], profiles: ["id", "user_id"] },
    keys: [
      ["orders.user_id > users.id", { on_delete: "no_action", on_update: "restrict" }],
      ["profiles.user_id > users.id", { kind: "one_to_one", on_delete: "cascade" }],
    ],
  });
  expect(lines).toContain(
    "user_id: bigInteger foreign:users.id onDelete:no_action onUpdate:restrict",
  );
  expect(lines).toContain("hasOne: Profile");
  expect(lines).toContain("hasMany: Order");
  expect(lines.filter((line) => line === "belongsTo: User")).toHaveLength(2);
  expect(omissions).toEqual([]);
});

test("EX-04.3 two keys between the same tables have methods of their own", () => {
  const { lines, omissions } = draftOf({
    tables: { users: ["id"], posts: ["id", "author_id", "editor_id", "user_id"] },
    keys: ["posts.author_id > users.id", "posts.editor_id > users.id", "posts.user_id > users.id"],
  });
  expect(lines).toContain("belongsTo: User:author, User:editor, User");
  expect(lines).toContain("hasMany: Post:author_post, Post:editor_post, Post");
  expect(omissions).toEqual([
    "users: The relationship to posts has to be hasMany(Post::class, 'author_id') in the model, since a draft cannot say its column",
    "users: The relationship to posts has to be hasMany(Post::class, 'editor_id') in the model, since a draft cannot say its column",
  ]);
});

test("EX-04.3 a column that does not end with _id has no entry of its own", () => {
  const { lines, omissions } = draftOf({
    tables: { countries: ["code"], users: ["id", "country_code", "manager"] },
    keys: ["users.country_code > countries.code", "users.manager > users.id"],
  });
  expect(lines).toContain("country_code: bigInteger foreign:countries.code");
  expect(lines).toContain("hasMany: user.code:country_code");
  expect(lines.some((line) => line.startsWith("belongsTo:"))).toBe(false);
  expect(omissions).toEqual([
    "users: The relationship to users has to be belongsTo(User::class, 'manager') in the model, since a draft cannot say its column",
    "users: The relationship to users has to be hasMany(User::class, 'manager') in the model, since a draft cannot say its column",
  ]);
});

test("EX-04.3 a method a model has already, or a column of its name, is not written again", () => {
  const { lines, omissions } = draftOf({
    tables: {
      trucks: ["id", "stops"],
      stops: ["id", "load_id", "truck", "truck_id"],
      casts: ["id", "truck_id"],
    },
    keys: ["stops.load_id > trucks.id", "casts.truck_id > trucks.id"],
  });
  // `load()` is a method of every model, and `casts()` of those Blueprint writes.
  expect(lines).toContain("belongsTo: Truck.id:load");
  expect(lines).toContain("hasMany: Stop:load_stop, Cast:truck_cast");
  expect(omissions[0]).toContain("hasMany(Stop::class, 'load_id')");
  expect(
    draftOf({
      tables: { loads: ["id"], stops: ["id", "load_id"] },
      keys: ["stops.load_id > loads.id"],
    }).omissions,
  ).toEqual([
    "stops: The foreign key (load_id) to loads (id) is left out, since the model has another method of the name it gets",
  ]);
});

test("EX-04.4 the keys a draft or its migrations cannot have are left out and said", () => {
  const { lines, omissions } = draftOf({
    tables: {
      a: ["id", "b_id"],
      b: ["id", "a_id"],
      shared: ["id", "first", "second"],
      "2fa codes": ["id"],
      others: ["id", "x_id", "code_id"],
    },
    keys: [
      "a.b_id > b.id",
      "b.a_id > a.id",
      "shared.id > others.id",
      "shared.first+shared.second > others.id+others.x_id",
      "others.x_id > a.id",
      "others.x_id > b.id",
      "others.code_id > 2fa codes.id",
      ["a.id > b.id", { kind: "many_to_many" }],
    ],
  });
  expect(lines.filter((line) => line.includes("foreign:"))).toEqual([
    "a_id: bigInteger foreign:a.id",
    "x_id: bigInteger foreign:a.id",
  ]);
  expect(omissions.filter((line) => !line.includes("in the model"))).toEqual([
    "a: The foreign key (b_id) to b (id) is left out, since b is made later",
    "a: a and b are many-to-many: that needs a join table, so no foreign key is written",
    "shared: The foreign key (id) to others (id) is left out, since Blueprint makes no key of a column named id",
    "shared: The foreign key (first, second) to others (id, x_id) is left out, since a draft has only keys of one column",
    "others: The foreign key (x_id) to b (id) is left out, since x_id is a key already",
    "others: The foreign key (code_id) to 2fa codes (id) is left out, since a draft cannot name it",
  ]);
});

test("EX-04.4 a key to the table itself needs the table's key first, but not in MySQL", () => {
  const parts = { tables: { pages: ["id", "page_id"] }, keys: ["pages.page_id > pages.id"] };
  for (const dialect of ["mysql", "sqlite"] as const) {
    expect(draftOf({ ...parts, dialect }).lines).toContain("page_id: bigInteger foreign:pages.id");
  }
  expect(draftOf({ ...parts, dialect: "postgresql" }).omissions[0]).toContain("is left out");
  const counting = { "pages.id": { auto_increment: true } };
  expect(draftOf({ ...parts, dialect: "postgresql", columns: counting }).lines).toContain(
    "page_id: bigInteger foreign:pages.id",
  );
});

test("EX-04.3 a uuid column keeps its relationship where its key would go to another table", () => {
  const uuidDraft = (tableName: string) =>
    draftOf({
      dialect: "postgresql",
      type: "uuid",
      tables: { [tableName]: ["id"], orders: ["id", "user_id"] },
      keys: [`orders.user_id > ${tableName}.id`],
    });
  expect(uuidDraft("users").lines).toContain("user_id: uuid foreign:users.id");
  const { lines, omissions } = uuidDraft("user");
  expect(lines).toContain("user_id: uuid:User");
  expect(lines).toContain("hasMany: Order");
  expect(omissions).toEqual([
    "orders: The foreign key (user_id) to user (id) is left out, since Blueprint may take user_id for a key to another table",
  ]);
});

test("EX-04.4 what Blueprint names itself and cannot is said", () => {
  const { omissions } = draftOf({
    dialect: "postgresql",
    type: "uuid",
    tables: { classes: ["id"], students: ["id", "class_id", "load_id", "2nd_id"] },
    keys: ["students.class_id > classes.id"],
  });
  expect(omissions.filter((line) => line.startsWith("students"))).toEqual([
    "students: The factory has to take TableClass for class_id, since Blueprint names another model",
    "students: The relationship Blueprint makes of load_id has to be named otherwise in the model, which cannot have its method",
    "students: The relationship Blueprint makes of 2nd_id has to be named otherwise in the model, which cannot have its method",
  ]);
});
