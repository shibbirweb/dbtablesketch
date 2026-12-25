import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import { describe, expect, test } from "vitest";

import {
  currentFormatVersion,
  diagramFileName,
  isDiagramFileName,
  readDiagramFile,
  schemaProblems,
  upgradeDocument,
  upgradeStepProblems,
  upgradeSteps,
  writeDiagramFile,
  type DocumentJson,
  type FileProblemCode,
  type UpgradeStep,
} from "./index";
import { knownDiagramParts } from "./known-parts";

const packageFolder = join(import.meta.dirname, "..");
const fixturesFolder = join(packageFolder, "fixtures");
const schemaPath = join(packageFolder, "schema", "dbtablesketch.schema.json");
const dataModelDoc = readFileSync(join(packageFolder, "../../docs/plans/06-data-model.md"), "utf8");

function fixtureNames(folder: string): string[] {
  return readdirSync(join(fixturesFolder, folder)).sort();
}

function readFixture(folder: string, name: string): string {
  return readFileSync(join(fixturesFolder, folder, name), "utf8");
}

const publishedSchema = JSON.parse(readFileSync(schemaPath, "utf8")) as Record<string, unknown>;
const definitions = publishedSchema.$defs as Record<string, Record<string, unknown>>;

/** The property names of a schema object, in order. */
function propertyNames(node: Record<string, unknown> | undefined): string[] {
  return Object.keys((node?.properties as Record<string, unknown> | undefined) ?? {});
}

/** The doc split into sections by `##`, `###` and `####` headings, keyed by heading. */
function docSections(markdown: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const part of markdown.split(/^#{2,4} /m).slice(1)) {
    const newline = part.indexOf("\n");
    found.set(part.slice(0, newline).trim(), part.slice(newline + 1));
  }
  return found;
}

/** The backticked field names in the first cell of a section's table rows, in order. */
function fieldNames(section: string): string[] {
  return section
    .split("\n")
    .map((line) => /^\| `([a-z_]+)` \|/.exec(line)?.[1])
    .filter((name): name is string => name !== undefined);
}

/** A copy of a JSON value with every object's keys in reverse order. */
function reverseKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(reverseKeys);
  }
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .reverse()
        .map(([key, child]) => [key, reverseKeys(child)]),
    );
  }
  return value;
}

/** The test-only step from the synthetic version 0 (fixtures/README.md). */
const syntheticStepFromVersion0: UpgradeStep = {
  fromVersion: 0,
  summary:
    "Rename relationship cardinality to kind; add relationship_style and layout.relationships",
  upgrade: (document) => {
    const settings = document.settings as Record<string, unknown>;
    settings.relationship_style = "labels";
    const layout = document.layout as Record<string, unknown>;
    layout.relationships = {};
    const schemaSection = document.schema as { relationships: Record<string, unknown>[] };
    schemaSection.relationships = schemaSection.relationships.map(
      ({ cardinality, ...relationship }) => ({ ...relationship, kind: cardinality }),
    );
    return document;
  },
};

describe("CR-06.1 saved documents follow the data model and the published schema", () => {
  const sections = docSections(dataModelDoc);
  const sectionToDefinition: [string, Record<string, unknown> | undefined][] = [
    ["Top level", publishedSchema],
    ["Settings", definitions.settings],
    ["Schema (namespace)", definitions.schema],
    ["Enum (named type)", definitions.enum],
    ["Table", definitions.table],
    ["Column", definitions.column],
    ["Index", definitions.index],
    ["Check", definitions.check],
    ["Relationship", definitions.relationship],
    ["Group", definitions.group],
    ["Sticky note", definitions.note],
  ];

  test.each(sectionToDefinition)(
    "CR-06.1 the schema has the fields of 06-data-model.md %s, in the doc's order",
    (heading, definition) => {
      const section = sections.get(heading);
      expect(section, `section ${heading}`).toBeDefined();
      expect(propertyNames(definition)).toEqual(fieldNames(section ?? ""));
    },
  );

  test("CR-06.1 the schema's column types have the fields of 06-data-model.md ColumnType", () => {
    const branches = (definitions.columnType?.oneOf ?? []) as Record<string, unknown>[];
    const fromSchema = new Set(branches.flatMap((branch) => propertyNames(branch)));
    expect([...fromSchema].sort()).toEqual(fieldNames(sections.get("ColumnType") ?? "").sort());
  });

  test("CR-06.1 the documents of 06-data-model.md follow the schema", () => {
    const example = /## Example\n\n```json\n([\s\S]*?)\n```/.exec(dataModelDoc)?.[1] ?? "";
    expect(schemaProblems(JSON.parse(example))).toEqual([]);
    const layoutBlock = /```json\n"layout": ([\s\S]*?)\n```/.exec(
      sections.get("Layout section") ?? "",
    )?.[1];
    const layout = JSON.parse(layoutBlock ?? "") as Record<string, Record<string, object>>;
    expect(Object.keys(layout)).toEqual(propertyNames(definitions.layout));
    const layoutDefinitions = definitions.layout?.properties as Record<
      string,
      { additionalProperties: Record<string, unknown> }
    >;
    // Each entry lists its fields in schema order, and a map's entries together show every
    // field (a relationship's line has a bend or a route, never both, so no one entry can).
    for (const [map, entries] of Object.entries(layout)) {
      const fieldsInOrder = propertyNames(layoutDefinitions[map]?.additionalProperties);
      const shownFields = new Set<string>();
      for (const entry of Object.values(entries)) {
        const fields = Object.keys(entry);
        expect(fields, map).toEqual(fieldsInOrder.filter((field) => fields.includes(field)));
        fields.forEach((field) => shownFields.add(field));
      }
      expect([...shownFields].sort(), map).toEqual([...fieldsInOrder].sort());
    }
  });

  test("CR-06.1 the published schema validates every valid fixture (Ajv, JSON Schema 2020-12)", () => {
    const ajv = new Ajv2020({ allErrors: true, strict: true, allowUnionTypes: true });
    addFormats(ajv);
    const validate = ajv.compile(publishedSchema);
    expect(fixtureNames("valid").length).toBeGreaterThanOrEqual(3);
    for (const name of fixtureNames("valid")) {
      const document = JSON.parse(readFixture("valid", name)) as DocumentJson;
      expect(validate(document), `${name}: ${ajv.errorsText(validate.errors)}`).toBe(true);
      expect(document.format).toBe("dbtablesketch");
      expect(document.format_version).toBe(currentFormatVersion);
    }
  });

  test("CR-06.1 the published schema refuses every invalid fixture", () => {
    const ajv = new Ajv2020({ allErrors: true, strict: true, allowUnionTypes: true });
    addFormats(ajv);
    const validate = ajv.compile(publishedSchema);
    for (const name of fixtureNames("invalid")) {
      let document: unknown;
      try {
        document = JSON.parse(readFixture("invalid", name));
      } catch {
        continue;
      }
      expect(validate(document), name).toBe(false);
    }
  });

  test("CR-06.1 every valid fixture reads without warnings and writes back byte for byte", () => {
    for (const name of fixtureNames("valid")) {
      const text = readFixture("valid", name);
      const result = readDiagramFile(text);
      expect(result.ok, name).toBe(true);
      if (!result.ok) {
        continue;
      }
      expect(result.readOnly).toBe(false);
      expect(result.upgradedFrom).toBeNull();
      expect(result.warnings).toEqual([]);
      expect(writeDiagramFile(result.diagram)).toBe(text);
    }
  });

  test("CR-06.1 the writer uses 2-space indentation, a final newline and the schema's key order", () => {
    const text = readFixture("valid", "every-field.dbts.json");
    const result = readDiagramFile(text);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const shuffled = reverseKeys(result.diagram) as typeof result.diagram;
    expect(Object.keys(shuffled)[0]).toBe("meta");
    const written = writeDiagramFile(shuffled);
    expect(written).toBe(text);
    expect(written.endsWith("}\n")).toBe(true);
    expect(written.split("\n")[1]).toBe('  "format": "dbtablesketch",');
  });

  test("CR-06.1 the writer sorts the layout maps by id", () => {
    const result = readDiagramFile(readFixture("valid", "blog.dbts.json"));
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const tables = result.diagram.layout.tables;
    const ids = Object.keys(tables).sort();
    result.diagram.layout.tables = { [ids[1]!]: tables[ids[1]!]!, [ids[0]!]: tables[ids[0]!]! };
    const written = writeDiagramFile(result.diagram);
    expect(written.indexOf(`"${ids[0]}": {`)).toBeGreaterThan(0);
    expect(written.indexOf(`"${ids[0]}": {`)).toBeLessThan(written.indexOf(`"${ids[1]}": {`));
  });

  test("CR-06.1 the writer refuses a document that breaks the format", () => {
    const result = readDiagramFile(readFixture("valid", "blog.dbts.json"));
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const broken = structuredClone(result.diagram);
    (broken.schema.tables[0] as { name: unknown }).name = 42;
    expect(() => writeDiagramFile(broken)).toThrow("/schema/tables/0/name: must be string");
    expect(() => writeDiagramFile({ ...result.diagram, format_version: 9 })).toThrow(
      "Only format version 8 can be written",
    );
  });

  const expectedProblems: Record<string, FileProblemCode> = {
    "column-type-name-and-enum.dbts.json": "invalid_document",
    "dbml-text-not-text.dbts.json": "invalid_document",
    "fractional-format-version.dbts.json": "invalid_version",
    "index-part-length-zero.dbts.json": "invalid_document",
    "json-array.dbts.json": "not_a_diagram",
    "layout-without-relationships.dbts.json": "invalid_document",
    "missing-format-version.dbts.json": "invalid_version",
    "negative-format-version.dbts.json": "invalid_version",
    "not-json.dbts.json": "not_json",
    "other-format.json": "not_a_diagram",
    "relationship-kind-one-to-many.dbts.json": "invalid_document",
    "table-color-not-hex.dbts.json": "invalid_document",
    "table-without-name.dbts.json": "invalid_document",
    "unknown-column-field.dbts.json": "invalid_document",
    "updated-at-not-a-date.dbts.json": "invalid_document",
  };

  test("CR-06.1 every invalid fixture is refused with its problem and where it is", () => {
    expect(fixtureNames("invalid")).toEqual(Object.keys(expectedProblems).sort());
    for (const [name, code] of Object.entries(expectedProblems)) {
      const result = readDiagramFile(readFixture("invalid", name));
      expect(result.ok, name).toBe(false);
      if (result.ok) {
        continue;
      }
      expect(result.problem.code, name).toBe(code);
      expect(result.problem.message.length).toBeGreaterThan(0);
      if (code === "invalid_document") {
        expect(result.problem.details.length, name).toBeGreaterThan(0);
      }
    }
    const unknownField = readDiagramFile(readFixture("invalid", "unknown-column-field.dbts.json"));
    expect(unknownField.ok ? [] : unknownField.problem.details).toContain(
      "/schema/tables/0/columns/0: must NOT have additional properties (collation)",
    );
  });
});

describe("CR-06.2 older documents are upgraded on open by ordered steps", () => {
  const version0 = readFixture("upgrade", "blog-version-0.dbts.json");

  test("CR-06.2 the synthetic version 0 fixture is upgraded to the current version", () => {
    const result = readDiagramFile(version0, {
      upgradeSteps: [syntheticStepFromVersion0, ...upgradeSteps],
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.readOnly).toBe(false);
    expect(result.upgradedFrom).toBe(0);
    expect(result.diagram.format_version).toBe(currentFormatVersion);
    expect(result.warnings).toEqual([
      "The diagram was saved in file format version 0; it was upgraded to version 8 and will be saved in that version.",
    ]);
    expect(writeDiagramFile(result.diagram)).toBe(readFixture("valid", "blog.dbts.json"));
  });

  test("CR-06.2 a version 1 document is upgraded to the current version by the shipped steps (RL-04.2)", () => {
    const result = readDiagramFile(readFixture("upgrade", "blog-version-1.dbts.json"));
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.readOnly).toBe(false);
    expect(result.upgradedFrom).toBe(1);
    expect(result.diagram.format_version).toBe(currentFormatVersion);
    expect(writeDiagramFile(result.diagram)).toBe(readFixture("valid", "blog.dbts.json"));
  });

  test("TB-14.1 a version 2 document is upgraded to the current version with every table unlocked", () => {
    const result = readDiagramFile(readFixture("upgrade", "blog-version-2.dbts.json"));
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.readOnly).toBe(false);
    expect(result.upgradedFrom).toBe(2);
    expect(result.diagram.format_version).toBe(currentFormatVersion);
    expect(Object.values(result.diagram.layout.tables).map((table) => table.locked)).toEqual([
      false,
      false,
    ]);
    expect(writeDiagramFile(result.diagram)).toBe(readFixture("valid", "blog.dbts.json"));
  });

  test("TB-14.1 a locked table is saved and read back locked", () => {
    const result = readDiagramFile(readFixture("valid", "every-field.dbts.json"));
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const lockedTableIds = Object.entries(result.diagram.layout.tables)
      .filter(([, table]) => table.locked)
      .map(([tableId]) => tableId);
    expect(lockedTableIds).toEqual(["01a2291d-7571-7152-8817-29b35f7b7c30"]);
    const withoutLocked = structuredClone(result.diagram);
    delete (withoutLocked.layout.tables[lockedTableIds[0]!] as { locked?: boolean }).locked;
    expect(() => writeDiagramFile(withoutLocked)).toThrow(
      "/layout/tables/01a2291d-7571-7152-8817-29b35f7b7c30: must have required property 'locked'",
    );
  });

  test("RL-12.4 a version 3 document opens upgraded with no line shaped by hand", () => {
    const result = readDiagramFile(readFixture("upgrade", "blog-version-3.dbts.json"));
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.readOnly).toBe(false);
    expect(result.upgradedFrom).toBe(3);
    expect(result.diagram.format_version).toBe(currentFormatVersion);
    const routes = Object.values(result.diagram.layout.relationships).filter(
      (relationshipLayout) => relationshipLayout.route,
    );
    expect(routes).toEqual([]);
    expect(writeDiagramFile(result.diagram)).toBe(readFixture("valid", "blog.dbts.json"));
  });

  test("CR-06.2 a version 4 document upgrades to the current version", () => {
    const result = readDiagramFile(readFixture("upgrade", "blog-version-4.dbts.json"));
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.readOnly).toBe(false);
    expect(result.upgradedFrom).toBe(4);
    expect(result.diagram.format_version).toBe(currentFormatVersion);
    expect(result.warnings).toEqual([
      "The diagram was saved in file format version 4; it was upgraded to version 8 and will be saved in that version.",
    ]);
    expect(writeDiagramFile(result.diagram)).toBe(readFixture("valid", "blog.dbts.json"));
  });

  test("DM-03.5 a version 5 document upgrades with autosave on every 20 seconds", () => {
    const version5 = readFixture("upgrade", "blog-version-5.dbts.json");
    expect(
      (JSON.parse(version5) as { settings: DocumentJson }).settings.autosave_seconds,
    ).toBeNull();
    const result = readDiagramFile(version5);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.readOnly).toBe(false);
    expect(result.upgradedFrom).toBe(5);
    expect(result.diagram.format_version).toBe(currentFormatVersion);
    expect(result.diagram.settings.autosave_seconds).toBe(20);
    expect(result.warnings).toEqual([
      "The diagram was saved in file format version 5; it was upgraded to version 8 and will be saved in that version.",
    ]);
    expect(writeDiagramFile(result.diagram)).toBe(readFixture("valid", "blog.dbts.json"));
  });

  test("DM-03.5 a version 5 document keeps its autosave interval when it upgrades", () => {
    const version5 = JSON.parse(readFixture("upgrade", "blog-version-5.dbts.json")) as {
      settings: DocumentJson;
    };
    version5.settings.autosave_seconds = 60;
    const result = readDiagramFile(JSON.stringify(version5));
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.upgradedFrom).toBe(5);
    expect(result.diagram.settings.autosave_seconds).toBe(60);
  });

  test("DM-03.5 a current document's null autosave stays null, autosave off", () => {
    const result = readDiagramFile(readFixture("valid", "empty.dbts.json"));
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.upgradedFrom).toBeNull();
    expect(result.diagram.format_version).toBe(currentFormatVersion);
    expect(result.diagram.settings.autosave_seconds).toBeNull();
    expect(writeDiagramFile(result.diagram)).toBe(readFixture("valid", "empty.dbts.json"));
  });

  test("CM-03.7 a version 6 document upgrades without a code mode text", () => {
    const version6 = readFixture("upgrade", "blog-version-6.dbts.json");
    expect(version6).not.toContain("dbml_text");
    const result = readDiagramFile(version6);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.readOnly).toBe(false);
    expect(result.upgradedFrom).toBe(6);
    expect(result.diagram.format_version).toBe(currentFormatVersion);
    expect(result.diagram.dbml_text).toBeNull();
    expect(writeDiagramFile(result.diagram)).toBe(readFixture("valid", "blog.dbts.json"));
  });

  test("CM-13.1 a version 7 document upgrades to version 8 with separate relationships in code", () => {
    const version7 = readFixture("upgrade", "blog-version-7.dbts.json");
    expect(version7).not.toContain("code_relationships");
    const result = readDiagramFile(version7);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.readOnly).toBe(false);
    expect(result.upgradedFrom).toBe(7);
    expect(result.diagram.format_version).toBe(8);
    expect(result.diagram.settings.code_relationships).toBe("separate");
    expect(writeDiagramFile(result.diagram)).toBe(readFixture("valid", "blog.dbts.json"));
  });

  test("CM-03.7 a code mode text with comments, tabs, CRLF and emoji comes back byte for byte", () => {
    const fileText = readFixture("valid", "dbml-text.dbts.json");
    const result = readDiagramFile(fileText);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    for (const part of ["// tabs", "\t", "\r\n\r\n", "📝", "👩‍💻", "Bücher, 注文"]) {
      expect(result.diagram.dbml_text).toContain(part);
    }
    expect(writeDiagramFile(result.diagram)).toBe(fileText);
  });

  test("EX-02.2 an index part's MySQL prefix length is saved and read back", () => {
    const result = readDiagramFile(readFixture("valid", "every-field.dbts.json"));
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const prefixParts = result.diagram.schema.tables
      .flatMap((table) => table.indexes)
      .flatMap((index) => index.parts)
      .filter((part) => "length" in part);
    expect(prefixParts).toEqual([
      { column_id: "01a2291d-7571-7142-926e-4923f6238f2f", order: "asc", length: 10 },
    ]);
  });

  test("RL-12.4 a line shaped by hand is saved and read back with its route", () => {
    const result = readDiagramFile(readFixture("valid", "every-field.dbts.json"));
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const relationshipId = "01a2291d-7571-7159-88b6-0c151bfe98fd";
    expect(result.diagram.layout.relationships[relationshipId]).toEqual({
      route: { from_side: "right", to_side: "left", vertical_xs: [580, 760], horizontal_ys: [420] },
    });
    const written = writeDiagramFile(result.diagram);
    expect(written).toBe(readFixture("valid", "every-field.dbts.json"));
    const readAgain = readDiagramFile(written);
    expect(readAgain.ok && readAgain.diagram.layout.relationships[relationshipId]).toEqual(
      result.diagram.layout.relationships[relationshipId],
    );
  });

  test("RL-12.4 a line has a route or a bend, never both", () => {
    const result = readDiagramFile(readFixture("valid", "every-field.dbts.json"));
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const both = structuredClone(result.diagram);
    const relationshipId = "01a2291d-7571-7159-88b6-0c151bfe98fd";
    both.layout.relationships[relationshipId]!.bend = { dx: 10, dy: 20 };
    expect(() => writeDiagramFile(both)).toThrow(
      `/layout/relationships/${relationshipId}/bend: boolean schema is false`,
    );
    const wrongSide = structuredClone(result.diagram);
    const route = wrongSide.layout.relationships[relationshipId]!.route!;
    (route as { from_side: string }).from_side = "top";
    expect(() => writeDiagramFile(wrongSide)).toThrow(
      `/layout/relationships/${relationshipId}/route/from_side: must be equal to one of the allowed values`,
    );
  });

  test("CR-06.2 the steps run in version order, whatever order they are listed in", () => {
    const recordingStep = (fromVersion: number): UpgradeStep => ({
      fromVersion,
      summary: `step from ${fromVersion}`,
      upgrade: (document) => ({
        ...document,
        steps_run: [...((document.steps_run as number[] | undefined) ?? []), fromVersion],
      }),
    });
    const steps = [recordingStep(2), recordingStep(0), recordingStep(3), recordingStep(1)];
    const result = upgradeDocument({ format_version: 0 }, 4, steps);
    expect(result).toEqual({ ok: true, document: { format_version: 4, steps_run: [0, 1, 2, 3] } });
    const fromMiddle = upgradeDocument({ format_version: 1 }, 4, steps);
    expect(fromMiddle).toEqual({ ok: true, document: { format_version: 4, steps_run: [1, 2, 3] } });
  });

  test("CR-06.2 a missing step stops the open instead of guessing", () => {
    const result = readDiagramFile(version0, { upgradeSteps: [] });
    expect(result.ok).toBe(false);
    expect(result.ok ? null : result.problem.code).toBe("missing_upgrade");
    const unchanged: UpgradeStep = {
      fromVersion: 0,
      summary: "changes nothing",
      upgrade: (document) => document,
    };
    expect(upgradeDocument({ format_version: 0 }, 2, [unchanged])).toEqual({
      ok: false,
      missingFromVersion: 1,
    });
  });

  test("CR-06.2 an upgrade leaves the caller's document unchanged", () => {
    const document = JSON.parse(version0) as DocumentJson;
    const before = structuredClone(document);
    upgradeDocument(document, 1, [syntheticStepFromVersion0]);
    expect(document).toEqual(before);
  });

  test("CR-06.2 an upgrade that produces a broken document is refused", () => {
    const careless: UpgradeStep = {
      fromVersion: 0,
      summary: "forgets the fields",
      upgrade: (document) => document,
    };
    const result = readDiagramFile(version0, { upgradeSteps: [careless, ...upgradeSteps] });
    expect(result.ok ? null : result.problem.code).toBe("invalid_document");
  });

  test("CR-06.2 the shipped steps form one chain up to the current version", () => {
    expect(upgradeStepProblems(upgradeSteps)).toEqual([]);
    const versions = upgradeSteps.map((step) => step.fromVersion).sort((a, b) => a - b);
    versions.forEach((version, index) => {
      expect(version).toBe(currentFormatVersion - versions.length + index);
    });
    expect(() =>
      upgradeDocument({ format_version: 0 }, 1, [
        syntheticStepFromVersion0,
        syntheticStepFromVersion0,
      ]),
    ).toThrow("Two steps upgrade from version 0");
  });
});

describe("CR-06.3 newer documents open read-only with a warning", () => {
  test("CR-06.3 a version 9 document opens read-only and says why", () => {
    const result = readDiagramFile(readFixture("newer", "blog-version-9.dbts.json"));
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.readOnly).toBe(true);
    expect(result.upgradedFrom).toBeNull();
    expect(result.diagram.schema.tables.map((table) => table.name)).toEqual(["users", "posts"]);
    expect(result.warnings).toEqual([
      "The diagram was saved by a newer version of DBTableSketch (file format version 9; this app reads up to version 8). It is open read-only: update DBTableSketch to edit it.",
    ]);
  });

  test("CR-06.3 a newer document whose known parts changed shape is refused, not misread", () => {
    const result = readDiagramFile(readFixture("newer", "tables-as-map-version-9.dbts.json"));
    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.problem.code).toBe("unreadable_newer_version");
    expect(result.problem.details).toContain("/schema/tables: must be array");
  });

  test("CR-06.3 every fixture in newer/ is from a newer version", () => {
    for (const name of fixtureNames("newer")) {
      const document = JSON.parse(readFixture("newer", name)) as DocumentJson;
      expect(document.format_version as number, name).toBeGreaterThan(currentFormatVersion);
    }
  });
});

describe("reading bytes", () => {
  test("reads UTF-8 bytes with or without a byte order mark", () => {
    const byteOrderMark = String.fromCharCode(0xfeff);
    const text = readFixture("valid", "empty.dbts.json");
    const bytes = new TextEncoder().encode(text);
    const withMark = new Uint8Array([0xef, 0xbb, 0xbf, ...bytes]);
    expect(readDiagramFile(bytes).ok).toBe(true);
    expect(readDiagramFile(withMark.buffer).ok).toBe(true);
    expect(readDiagramFile(`${byteOrderMark}${text}`).ok).toBe(true);
  });

  test("refuses bytes that are not UTF-8", () => {
    const result = readDiagramFile(new Uint8Array([0x7b, 0xff, 0xfe, 0x7d]));
    expect(result.ok ? null : result.problem.code).toBe("not_json");
  });
});

describe("the known parts of a newer document", () => {
  const everyField = JSON.parse(readFixture("valid", "every-field.dbts.json"));

  test("VH-05.1 a document of this version keeps every field", () => {
    expect(knownDiagramParts(everyField)).toEqual(everyField);
  });

  test("VH-05.1 fields this version does not know are left out at every depth", () => {
    const withNewFields = (value: unknown): unknown => {
      if (Array.isArray(value)) {
        return value.map(withNewFields);
      }
      if (value === null || typeof value !== "object") {
        return value;
      }
      const fields = Object.entries(value).map(([field, inner]) => [field, withNewFields(inner)]);
      return { ...Object.fromEntries(fields), field_of_a_newer_app: { kept: false } };
    };
    const newer = withNewFields(everyField) as typeof everyField;
    // The maps of the layout section are keyed by object id, so any key is a known one there.
    for (const places of Object.values(newer.layout) as Record<string, unknown>[]) {
      delete places.field_of_a_newer_app;
    }
    expect(knownDiagramParts(newer)).toEqual(everyField);
  });
});

describe("file names", () => {
  test("a diagram's file name is its name, made safe, plus .dbts.json", () => {
    expect(diagramFileName("Blog")).toBe("Blog.dbts.json");
    expect(diagramFileName('Sales: Q1/Q2 "draft"?')).toBe("Sales- Q1-Q2 -draft--.dbts.json");
    expect(diagramFileName("  ..hidden. ")).toBe("hidden.dbts.json");
    expect(diagramFileName("tab\there\u0007")).toBe("tab here-.dbts.json");
    expect(diagramFileName("")).toBe("diagram.dbts.json");
    expect(diagramFileName("...")).toBe("diagram.dbts.json");
    expect(diagramFileName("x".repeat(300))).toBe(`${"x".repeat(120)}.dbts.json`);
    expect(diagramFileName("Café 数据库")).toBe("Café 数据库.dbts.json");
  });

  test("a long run of spaces, tabs or dots in a name stays fast", () => {
    const started = performance.now();
    expect(diagramFileName(`${"\t".repeat(50000)}a${".".repeat(50000)}`)).toBe("a.dbts.json");
    expect(diagramFileName(`a${" ".repeat(50000)}b${" .".repeat(50000)}`)).toBe("a b.dbts.json");
    expect(performance.now() - started).toBeLessThan(500);
  });

  test("diagram files are recognised by their extension in any letter case", () => {
    expect(isDiagramFileName("blog.dbts.json")).toBe(true);
    expect(isDiagramFileName("BLOG.DBTS.JSON")).toBe(true);
    expect(isDiagramFileName("blog.json")).toBe(false);
  });
});
