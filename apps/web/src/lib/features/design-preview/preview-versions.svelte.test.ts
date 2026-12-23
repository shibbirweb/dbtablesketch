import { describe, expect, test } from "vitest";

import { PreviewDiagram } from "./preview-diagram.svelte.ts";
import { previewSampleFor } from "./preview-samples.ts";
import { PreviewVersions } from "./preview-versions.svelte.ts";

function openPreview() {
  const diagram = new PreviewDiagram(previewSampleFor("online-shop"), "Online shop");
  const versions = new PreviewVersions(diagram, () => "2026-12-23T12:00:00.000Z");
  return { diagram, versions };
}

const names = (versions: PreviewVersions) => versions.versions.map((version) => version.name);

describe("the design preview's versions", () => {
  test("VH-02.1 it starts with two, and a new one is listed first", () => {
    const { versions } = openPreview();
    expect(names(versions)).toEqual(["Reviewed with the team", "First draft"]);
    versions.tag({ name: "Release 1", note: "Shipped" });
    expect(names(versions)).toEqual(["Release 1", "Reviewed with the team", "First draft"]);
  });

  test("VH-04.2 restoring puts the copy back as one undo step, and edits never change the copy", () => {
    const { diagram, versions } = openPreview();
    versions.tag({ name: "Release 1", note: "" });
    const release = versions.versions[0]!;
    const table = diagram.tables[0]!;
    const nameWhenTagged = table.name;
    diagram.renameTable(table.id, "renamed_once");
    versions.restore(release, false);
    expect(diagram.table(table.id)?.name).toBe(nameWhenTagged);
    diagram.undo();
    expect(diagram.historyEvent?.label).toBe("Restore version");
    expect(diagram.table(table.id)?.name).toBe("renamed_once");

    versions.restore(release, false);
    diagram.renameTable(table.id, "renamed_twice");
    versions.restore(release, false);
    expect(diagram.table(table.id)?.name).toBe(nameWhenTagged);
  });

  test("VH-04.1 restoring can tag the current diagram first", () => {
    const { diagram, versions } = openPreview();
    const groupCount = diagram.groups.length;
    expect(groupCount).toBeGreaterThan(0);
    versions.restore(versions.versions[1]!, true);
    expect(diagram.groups).toHaveLength(0);
    expect(names(versions)[0]).toBe("Before restoring First draft");
    versions.restore(versions.versions[0]!, false);
    expect(diagram.groups).toHaveLength(groupCount);
  });

  test("VH-02.3 Delete version removes only that one", () => {
    const { versions } = openPreview();
    versions.remove(versions.versions[0]!);
    expect(names(versions)).toEqual(["First draft"]);
  });
});
