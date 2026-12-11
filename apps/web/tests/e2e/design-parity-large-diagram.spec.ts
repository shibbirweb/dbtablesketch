// The real canvas's name-only level matches the design preview (PF-01.2, CV-19.4, D3 of the
// large diagram plan): below 25% every table is its header card, so the real canvas at 10% is
// compared pixel by pixel with the preview at 10% (its lowest zoom step) with Table names only
// chosen, both preview samples, light and dark. Every table, group and note is compared; the
// lines are not, since at the name-only level they leave out their ends and labels (RL-10).
import { test, type TestInfo } from "@playwright/test";

import {
  type CanvasSide,
  type ComparisonLevel,
  type Comparison,
  type DiagramRect,
  compareRect,
  diagramRectOf,
  expectNoDifferences,
  openBoth,
  parityPageOptions,
  paritySamples,
  previewTableRect,
  readFixture,
  type SampleId,
  themes,
} from "./design-parity-pages";

test.use(parityPageOptions);
test.describe.configure({ mode: "parallel" });

/** 10%: the preview's lowest step, seven presses of `-` after Ctrl+0. */
const nameOnlyLevel: ComparisonLevel = {
  name: "10%",
  zoom: 0.1,
  zoomOutPresses: 7,
  isKeysLevel: false,
  isNameOnlyLevel: true,
  acceptsGroupDifference: false,
};

/** Each group, note and table of the sample at the name-only level. */
async function compareTablesGroupsAndNotes(
  testInfo: TestInfo,
  preview: CanvasSide,
  real: CanvasSide,
  sampleId: SampleId,
): Promise<Comparison[]> {
  const { diagram } = readFixture(sampleId);
  const comparisons: Comparison[] = [];
  const compare = (label: string, rect: DiagramRect) =>
    compareRect(testInfo, preview, real, label, rect, 12, []);
  for (const group of diagram.schema.groups) {
    // The preview's own id: the fixture renames a group that shares a table's id.
    const previewGroupId = group.id.replace(/-group$/, "");
    comparisons.push(
      await compare(
        `group ${group.id}`,
        await diagramRectOf(preview, `[data-group-region="${previewGroupId}"]`),
      ),
    );
  }
  for (const note of diagram.schema.notes) {
    comparisons.push(
      await compare(
        `note ${note.id}`,
        await diagramRectOf(preview, `[data-note-node="${note.id}"]`),
      ),
    );
  }
  for (const table of diagram.schema.tables) {
    comparisons.push(await compare(`table ${table.id}`, await previewTableRect(preview, table.id)));
  }
  return comparisons;
}

for (const sample of paritySamples) {
  for (const theme of themes) {
    test(`PF-01.2 the ${sample.name} at the name-only level matches the design preview's Table names only at 10% in the ${theme} theme`, async ({
      browser,
    }, testInfo) => {
      test.setTimeout(120_000);
      const { preview, real, close } = await openBoth(browser, sample.id, theme, nameOnlyLevel);
      expectNoDifferences(await compareTablesGroupsAndNotes(testInfo, preview, real, sample.id));
      await close();
    });
  }
}
