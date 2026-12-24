// Code mode from end to end on the static build; its twins on a server are in
// tests/server/code-mode-whole.spec.ts.
import { test } from "@playwright/test";

import { staticBuildDiagrams } from "./browser-diagrams";
import { readSavedDocumentText } from "./browser-storage";
import { codeInDocument, writeDiagramInCode } from "./code-mode-whole-steps";
import { saveInBrowser, withoutFileSystemAccess } from "./diagram-files";

test.use({ viewport: { width: 2300, height: 1000 } });

test("CM-03.7 CM-04.5 CM-05.5 a schema written in code, changed on the canvas, broken, mended and undone is saved byte for byte", async ({
  page,
}) => {
  await withoutFileSystemAccess(page);
  await writeDiagramInCode(page, {
    listAddress: staticBuildDiagrams.listAddress,
    save: () => saveInBrowser(page),
    readSavedCode: async (diagramId) =>
      codeInDocument(await readSavedDocumentText(page, diagramId, staticBuildDiagrams)),
  });
});
