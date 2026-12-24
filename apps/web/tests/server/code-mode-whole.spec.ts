// Code mode from end to end against the real binary (CM-03.7): the steps of
// tests/e2e/code-mode-whole.spec.ts on a diagram kept on the server and on one of the playground.
import { playgroundDiagrams } from "../e2e/browser-diagrams";
import { readSavedDocumentText } from "../e2e/browser-storage";
import { codeInDocument, writeDiagramInCode } from "../e2e/code-mode-whole-steps";
import { saveInBrowser, withoutFileSystemAccess } from "../e2e/diagram-files";
import { setUpThroughApi } from "./account-steps";
import { storedDocument } from "./diagram-steps";
import { expect, test } from "./server-fixture";

test.use({ viewport: { width: 2300, height: 1000 } });

test("CM-03.7 on the server a schema written in code, changed on the canvas, broken, mended and undone is saved byte for byte", async ({
  page,
}) => {
  await setUpThroughApi(page.request);
  await writeDiagramInCode(page, {
    listAddress: "/",
    save: async () => {
      await page.keyboard.press("ControlOrMeta+s");
      await expect(page.getByTestId("saved-state")).toHaveText(/^saved /);
    },
    readSavedCode: async (diagramId) => {
      const { document } = await storedDocument(page, diagramId);
      return codeInDocument(JSON.stringify(document));
    },
  });
});

test("CM-03.7 on /draw a schema written in code, changed on the canvas, broken, mended and undone is saved byte for byte", async ({
  page,
  request,
}) => {
  await setUpThroughApi(request);
  await withoutFileSystemAccess(page);
  await writeDiagramInCode(page, {
    listAddress: playgroundDiagrams.listAddress,
    save: () => saveInBrowser(page),
    readSavedCode: async (diagramId) =>
      codeInDocument(await readSavedDocumentText(page, diagramId, playgroundDiagrams)),
  });
});
