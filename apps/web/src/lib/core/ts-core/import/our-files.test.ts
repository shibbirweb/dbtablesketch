// Importing our own files into a diagram that has objects (IM-11). The cases are shared
// (packages/core-protocol/fixtures/import-our-files/cases.json): each opens a diagram file as the
// canvas, imports another one into it and lists the reading and every object after. The Rust core
// runs the same file (crates/dbtablesketch-core/src/import/our_files_tests.rs).
// `WRITE_IMPORT_OUR_FILES_FIXTURES=1` rewrites what is expected from this core.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

import type { Diagram, Id, Operation, RequestResult } from "@dbtablesketch/core-protocol";
import { inProcessTransport } from "@dbtablesketch/core-protocol/conformance";
import { afterAll, describe, expect, test } from "vitest";

import { CoreClient, type CoreRequestError } from "../../core-client";
import { columnTypeText } from "../column-type-text";
import { createTypescriptCore } from "../index";

/** A diagram file fixture, with the values at some JSON pointers replaced. */
type FileSource = { file: string; set: Record<string, unknown> };

type Expected = {
  dialect: string;
  warnings: { line: number | null; message: string }[];
  conflicts: string[];
  conflicting_groups: string[];
  conflicting_enums: string[];
  /** Every object after the import, in words. */
  objects: string[];
};

type ImportCase = {
  title: string;
  canvas: FileSource;
  import: FileSource;
  on_conflict: "keep_both" | "override";
  /** What changes on the canvas between the parse and the apply. */
  between?: Operation[];
  expected?: Expected;
};

type OurFilesCases = {
  cases: Record<string, ImportCase[]>;
  /** The message each `invalid/` and `newer/` file is refused with. */
  refused_files: Record<string, string>;
};

const repositoryRoot = new URL("../../../../../../../", import.meta.url);
const diagramFiles = new URL("packages/file-format/fixtures/", repositoryRoot);
const casesFile = new URL(
  "packages/core-protocol/fixtures/import-our-files/cases.json",
  repositoryRoot,
);
const isWritingFixtures = process.env.WRITE_IMPORT_OUR_FILES_FIXTURES === "1";
const ourFilesCases = JSON.parse(readFileSync(casesFile, "utf8")) as OurFilesCases;

afterAll(() => {
  if (isWritingFixtures) {
    writeFileSync(casesFile, `${JSON.stringify(ourFilesCases, null, 2)}\n`);
  }
});

function bytesOf(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

function documentFrom(source: FileSource): Diagram {
  const document = JSON.parse(readFileSync(new URL(source.file, diagramFiles), "utf8")) as Diagram;
  for (const [pointer, value] of Object.entries(source.set)) {
    const keys = pointer.slice(1).split("/");
    const lastKey = keys.pop()!;
    const parent = keys.reduce<unknown>(
      (owner, key) => (owner as Record<string, unknown>)[key],
      document,
    );
    (parent as Record<string, unknown>)[lastKey] = value;
  }
  return document;
}

async function openCanvas(source: FileSource): Promise<CoreClient> {
  const client = new CoreClient(inProcessTransport(createTypescriptCore()));
  await client.request("open", { bytes: bytesOf(JSON.stringify(documentFrom(source))) });
  return client;
}

async function documentOf(client: CoreClient): Promise<Diagram> {
  const { bytes } = await client.request("serialize", { format: "dbtablesketch" });
  return JSON.parse(new TextDecoder().decode(bytes)) as Diagram;
}

/** The diagram as text, without its save time. */
async function contentOf(client: CoreClient): Promise<string> {
  const { name, dialect, settings, schema, layout } = await documentOf(client);
  return JSON.stringify([name, dialect, settings, schema, layout]);
}

function parseFile(client: CoreClient, text: string) {
  return client.request("import.parse", { bytes: bytesOf(text), format: "dbtablesketch" });
}

/** Every object in words, names in place of ids; a reference that leads nowhere fails. */
function describeObjects({ schema, layout }: Diagram): string[] {
  const named = <Named extends { id: Id }>(objects: Named[], id: Id): Named => {
    const found = objects.find((object) => object.id === id);
    if (!found) {
      throw new Error(`Nothing has the id ${id}`);
    }
    return found;
  };
  const schemaPrefix = (schemaId: Id | null) =>
    schemaId ? `${named(schema.schemas, schemaId).name}.` : "";
  const inGroup = (groupId: Id | null) =>
    groupId ? ` in ${named(schema.groups, groupId).name}` : "";
  const place = (position: { x: number; y: number }) => `at ${position.x},${position.y}`;
  const enumNames = new Map(schema.enums.map((namedEnum) => [namedEnum.id, namedEnum.name]));
  const endText = (end: { table_id: Id; column_ids: Id[] }) => {
    const table = named(schema.tables, end.table_id);
    const columnNames = end.column_ids.map((columnId) => named(table.columns, columnId).name);
    return `${table.name}(${columnNames.join(", ")})`;
  };
  return [
    ...schema.schemas.map((namespace) => `schema ${namespace.name}`),
    ...schema.enums.map(
      (namedEnum) =>
        `enum ${schemaPrefix(namedEnum.schema_id)}${namedEnum.name}: ${namedEnum.values.map((value) => value.name).join(", ")} (${namedEnum.comment})`,
    ),
    ...schema.groups.map(
      (group) => `group ${group.name} ${group.color} ${place(layout.groups[group.id]!)}`,
    ),
    ...schema.tables.flatMap((table) => {
      const columnName = (columnId: Id) => named(table.columns, columnId).name;
      return [
        `table ${schemaPrefix(table.schema_id)}${table.name}${inGroup(table.group_id)} ${place(layout.tables[table.id]!)}`,
        ...table.columns.map((column) => {
          if ("enum_id" in column.type) {
            named(schema.enums, column.type.enum_id);
          }
          const checks = column.checks.map((check) => ` check ${check.expression}`);
          const defaultText =
            column.default?.kind === "expression"
              ? ` default ${column.default.value}`
              : column.default?.kind === "string"
                ? ` default the text ${column.default.value}`
                : "";
          return `  ${column.name} ${columnTypeText(column.type, enumNames)}${defaultText}${checks.join("")}`;
        }),
        ...table.indexes.map((index) => {
          const parts = index.parts.map((part) =>
            "column_id" in part ? columnName(part.column_id) : part.expression,
          );
          return `  index (${parts.join(", ")})`;
        }),
        ...(table.records
          ? [
              `  records (${table.records.columns.map(columnName).join(", ")}): ${table.records.rows.length} rows`,
            ]
          : []),
      ];
    }),
    ...schema.relationships.map((relationship) => {
      const line = layout.relationships[relationship.id];
      const route = line?.route
        ? ` route ${line.route.vertical_xs.join(",")} ${line.route.horizontal_ys.join(",")}`
        : "";
      const bend = line?.bend ? ` bend ${line.bend.dx},${line.bend.dy}` : "";
      return `relationship ${endText(relationship.from)} > ${endText(relationship.to)}${route}${bend}`;
    }),
    ...schema.notes.map(
      (note) =>
        `note ${note.name ?? "without a name"}${inGroup(note.group_id)} ${place(layout.notes[note.id]!)}`,
    ),
  ];
}

/** Every object id of a diagram: the `id` fields, wherever they are. */
function objectIdsOf(document: Diagram): Id[] {
  const ids: Id[] = [];
  JSON.stringify([document.schema], (key, value: unknown) => {
    if (key === "id") {
      ids.push(value as Id);
    }
    return value;
  });
  return ids;
}

/** Runs a case: the reading and the objects after; then undo and redo. */
async function runCase(importCase: ImportCase) {
  const client = await openCanvas(importCase.canvas);
  const canvas = await documentOf(client);
  const file = documentFrom(importCase.import);
  const parsed: RequestResult<"import.parse"> = await parseFile(client, JSON.stringify(file));
  if (importCase.between) {
    await client.request("apply", { label: "Edit", merge_key: null, ops: importCase.between });
  }
  const before = await contentOf(client);
  const { name, dialect, settings } = await documentOf(client);
  const applied = await client.request("import.apply", {
    import_id: parsed.import_id,
    on_conflict: importCase.on_conflict,
  });
  const document = await documentOf(client);
  const reading: Expected = {
    dialect: parsed.dialect,
    warnings: parsed.warnings,
    conflicts: parsed.conflicts,
    conflicting_groups: parsed.conflicting_groups,
    conflicting_enums: parsed.conflicting_enums,
    objects: describeObjects(document),
  };
  if (isWritingFixtures) {
    importCase.expected = reading;
  }
  expect(reading, importCase.title).toEqual(importCase.expected);
  // The file's name, dialect and settings are never applied (IM-11.4).
  expect([document.name, document.dialect, document.settings]).toEqual([name, dialect, settings]);
  const imported = await contentOf(client);
  await client.request("undo", {});
  expect(await contentOf(client), `undo: ${importCase.title}`).toBe(before);
  await client.request("redo", {});
  expect(await contentOf(client), `redo: ${importCase.title}`).toBe(imported);
  client.close();
  return { canvas, file, document, createdIds: applied.created_ids };
}

async function runCases(criterion: string) {
  const cases = ourFilesCases.cases[criterion]!;
  expect(cases.length).toBeGreaterThan(0);
  for (const importCase of cases) {
    await runCase(importCase);
  }
}

describe("our own files into a diagram that has objects", () => {
  test("IM-11.1 every object comes with a new id and every reference leads to an object", async () => {
    await runCases("IM-11.1");
    const { canvas, file, document } = await runCase(ourFilesCases.cases["IM-11.1"]![0]!);
    const canvasIds = objectIdsOf(canvas);
    const ids = objectIdsOf(document);
    // The schema is joined; everything else is added.
    expect(ids).toHaveLength(
      canvasIds.length + objectIdsOf(file).length - file.schema.schemas.length,
    );
    expect(new Set(ids).size).toBe(ids.length);
  });

  test("IM-11.2 clashing groups and enums are listed; Keep both renames the imported ones, Override replaces the existing ones", async () => {
    await runCases("IM-11.2");
    const { canvas, document } = await runCase(ourFilesCases.cases["IM-11.2"]![1]!);
    // The overridden enum is still the canvas's own.
    expect(document.schema.enums.map((namedEnum) => namedEnum.id)).toEqual(
      canvas.schema.enums.map((namedEnum) => namedEnum.id),
    );
  });

  test("IM-11.2 SQL goes on joining an enum with the same name", async () => {
    const client = await openCanvas({ file: "valid/every-field.dbts.json", set: {} });
    const parsed = await client.request("import.parse", {
      bytes: bytesOf("CREATE TYPE core.order_status AS ENUM ('a'); CREATE TABLE parcels (id int);"),
      format: "sql",
      dialect: "postgresql",
    });
    expect([parsed.conflicting_groups, parsed.conflicting_enums]).toEqual([[], []]);
    await client.request("import.apply", { import_id: parsed.import_id, on_conflict: "override" });
    const { enums } = (await documentOf(client)).schema;
    expect(enums.map((namedEnum) => [namedEnum.name, namedEnum.values.length])).toEqual([
      ["order_status", 2],
    ]);
    client.close();
  });

  test("IM-11.3 every table, group, note and line waypoint moves by one offset", async () => {
    const { canvas, file, document } = await runCase(ourFilesCases.cases["IM-11.1"]![0]!);
    const placesOf = ({ schema, layout }: Diagram, startsAfter?: Diagram["schema"]) => {
      const placesIn = (kind: "tables" | "groups" | "notes") =>
        schema[kind].slice(startsAfter?.[kind].length ?? 0).map(({ id }) => {
          const { x, y } = layout[kind][id]!;
          return [x, y] as const;
        });
      const routes = schema.relationships
        .slice(startsAfter?.relationships.length ?? 0)
        .flatMap(({ id }) => layout.relationships[id]?.route ?? []);
      const objects = [...placesIn("tables"), ...placesIn("groups"), ...placesIn("notes")];
      return {
        xs: [...objects.map(([x]) => x), ...routes.flatMap((route) => route.vertical_xs)],
        ys: [...objects.map(([, y]) => y), ...routes.flatMap((route) => route.horizontal_ys)],
      };
    };
    const inFile = placesOf(file);
    const onCanvas = placesOf(document, canvas.schema);
    const offsets = (after: number[], before: number[]) =>
      new Set(after.map((position, index) => position - before[index]!));
    // 4 tables, 1 group and 2 notes, then the route's 2 vertical runs and 1 horizontal one.
    expect([inFile.xs.length, inFile.ys.length]).toEqual([9, 8]);
    expect([onCanvas.xs.length, onCanvas.ys.length]).toEqual([9, 8]);
    expect(offsets(onCanvas.xs, inFile.xs).size).toBe(1);
    expect(offsets(onCanvas.ys, inFile.ys).size).toBe(1);
    expect([...offsets(onCanvas.xs, inFile.xs)][0]).not.toBe(0);
  });

  test("IM-11.4 a file in another dialect has its types converted to the diagram's, with each inexact one in the log", async () => {
    await runCases("IM-11.4");
  });

  test("IM-11.5 a file of every older version imports after its upgrade", async () => {
    const importedObjects = async (file: string) => {
      const client = await openCanvas({ file: "valid/every-field.dbts.json", set: {} });
      const parsed = await parseFile(client, readFileSync(new URL(file, diagramFiles), "utf8"));
      await client.request("import.apply", {
        import_id: parsed.import_id,
        on_conflict: "keep_both",
      });
      const objects = describeObjects(await documentOf(client));
      client.close();
      return { objects, warnings: parsed.warnings.map((warning) => warning.message) };
    };
    const current = await importedObjects("valid/blog.dbts.json");
    expect(current.warnings).toEqual([]);
    // Version 0 never shipped: only the format's own tests have an upgrade step for it.
    const [syntheticFile, ...olderFiles] = readdirSync(new URL("upgrade/", diagramFiles)).sort();
    await expect(importedObjects(`upgrade/${syntheticFile}`)).rejects.toThrow(
      "no step from version 0",
    );
    expect(olderFiles).toHaveLength(7);
    for (const [index, file] of olderFiles.entries()) {
      const version = index + 1;
      const older = await importedObjects(`upgrade/${file}`);
      expect(older.objects, file).toEqual(current.objects);
      expect(older.warnings, file).toEqual([
        expect.stringContaining(`was saved in file format version ${version}; it was upgraded`),
      ]);
    }
  });

  test("IM-11.5 a newer file is refused naming both versions, an invalid one with its first problem and JSON path", async () => {
    const client = await openCanvas({ file: "valid/blog.dbts.json", set: {} });
    const refused: Record<string, string> = {};
    for (const folder of ["invalid", "newer"]) {
      for (const file of readdirSync(new URL(`${folder}/`, diagramFiles)).sort()) {
        const text = readFileSync(new URL(`${folder}/${file}`, diagramFiles), "utf8");
        const failure = await parseFile(client, text).then(
          () => null,
          (error: CoreRequestError) => error,
        );
        expect(failure?.code, file).toBe(folder === "newer" ? "unsupported" : "parse_error");
        refused[`${folder}/${file}`] = failure!.message;
      }
    }
    if (isWritingFixtures) {
      ourFilesCases.refused_files = refused;
    }
    expect(refused).toEqual(ourFilesCases.refused_files);
    client.close();
  });
});
