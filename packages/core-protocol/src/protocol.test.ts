import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

import { errorCodes, eventTypes, operationTypes, requestTypes } from "./index";

const doc = readFileSync(
  join(import.meta.dirname, "../../../docs/plans/09-core-interface.md"),
  "utf8",
);

/** The doc split into `## ` sections, keyed by heading. */
function sections(markdown: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const part of markdown.split(/^## /m).slice(1)) {
    const newline = part.indexOf("\n");
    found.set(part.slice(0, newline).trim(), part.slice(newline + 1));
  }
  return found;
}

/** Backticked names in the first cell of each table row, skipping the header row. */
function firstCells(section: string): string[] {
  return section
    .split("\n")
    .filter((line) => line.startsWith("| `") || line.startsWith("| event `"))
    .map((line) => /^\| (event )?`([^`]+)`/.exec(line))
    .filter((match): match is RegExpExecArray => match !== null)
    .map((match) => (match[1] ? `event:${match[2]}` : (match[2] ?? "")));
}

const bySection = sections(doc);
const requestSections = [
  "Session requests",
  "History",
  "Viewing: viewport subscription",
  "Import",
  "Export",
  "Tools",
  "Code mode (Phase 2)",
];

describe("the package matches 09-core-interface.md", () => {
  test("CR-01.1 every request in the doc has a type, and no other request does", () => {
    const fromDoc = requestSections.flatMap((name) => {
      const section = bySection.get(name);
      expect(section, `section ${name}`).toBeDefined();
      return firstCells(section ?? "").filter((cell) => !cell.startsWith("event:"));
    });
    fromDoc.push("apply");
    expect([...requestTypes].sort()).toEqual([...new Set(fromDoc)].sort());
  });

  test("CR-01.1 every operation in the doc has a type, and no other operation does", () => {
    const editing = bySection.get("Editing: `apply`") ?? "";
    const table = editing.slice(
      editing.indexOf("| Group | Operations |"),
      editing.indexOf("Update operations carry"),
    );
    const fromDoc = [...table.matchAll(/`([a-z_]+\.[a-z_]+)`/g)].map(([, name]) => name);
    expect(fromDoc.length).toBeGreaterThan(40);
    expect([...operationTypes].sort()).toEqual([...new Set(fromDoc)].sort());
  });

  test("CR-01.1 every event in the doc has a type, and no other event does", () => {
    const events = firstCells(bySection.get("Events (core to UI)") ?? "");
    const codeMode = firstCells(bySection.get("Code mode (Phase 2)") ?? "")
      .filter((cell) => cell.startsWith("event:"))
      .map((cell) => cell.slice("event:".length));
    expect([...eventTypes].sort()).toEqual([...events, ...codeMode].sort());
  });

  test("CR-01.1 the error codes match the doc", () => {
    const line = doc.split("\n").find((text) => text.startsWith("Error codes:")) ?? "";
    const paragraph = doc.slice(doc.indexOf(line), doc.indexOf("\n\n", doc.indexOf(line)));
    const fromDoc = [...paragraph.matchAll(/`([a-z_]+)`/g)].map(([, code]) => code);
    expect([...errorCodes]).toEqual(fromDoc);
  });
});
