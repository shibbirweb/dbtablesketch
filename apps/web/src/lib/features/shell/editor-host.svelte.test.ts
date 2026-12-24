import type { Component } from "svelte";
import { describe, expect, test } from "vitest";

import { EditorHost, type DiagramRoute } from "./editor-host.svelte.ts";

const Editor = (() => ({})) as unknown as Component;
const editorPage = (id: string, base = ""): DiagramRoute => ({
  route: { id: `${base}/d/[id]` },
  params: { id },
});
const docsPage = (id: string, base = ""): DiagramRoute => ({
  route: { id: `${base}/d/[id]/docs/[...tablePath]` },
  params: { id, tablePath: "users" },
});
const versionPage: DiagramRoute = {
  route: { id: "/d/[id]/versions/[versionId]" },
  params: { id: "shop", versionId: "first" },
};
const listPage: DiagramRoute = { route: { id: "/" }, params: {} };

/** A host whose page the test changes, with the editor of the diagram `shop` open. */
function openEditor(base = "") {
  let shownPage = $state.raw(editorPage("shop", base));
  const host = new EditorHost(() => shownPage);
  host.show(Editor, "shop");
  return { host, goTo: (page: DiagramRoute) => (shownPage = page) };
}

describe("the editor behind the docs", () => {
  test.each(["", "/draw"])("DC-01.3 stays open on its diagram's docs and back, %s", (base) => {
    const { host, goTo } = openEditor(base);
    expect(host.isBehindDocs).toBe(false);
    expect(host.keepsEditorOnWayTo(docsPage("shop", base))).toBe(true);
    goTo(docsPage("shop", base));
    expect(host.Editor).toBe(Editor);
    expect(host.isBehindDocs).toBe(true);
    expect(host.keepsEditorOnWayTo(docsPage("shop", base))).toBe(true);
    expect(host.keepsEditorOnWayTo(editorPage("shop", base))).toBe(true);
    goTo(editorPage("shop", base));
    expect(host.Editor).toBe(Editor);
  });

  test("PG-08.4 closes on the way to any other page, so leaving asks first", () => {
    const { host, goTo } = openEditor();
    for (const from of [editorPage("shop"), docsPage("shop")]) {
      goTo(from);
      for (const to of [listPage, versionPage, docsPage("blog"), editorPage("blog"), null]) {
        expect(host.keepsEditorOnWayTo(to)).toBe(false);
      }
    }
    goTo(docsPage("blog"));
    expect(host.Editor).toBeNull();
  });

  test("an editor that closed is not started again by the docs", () => {
    const { host, goTo } = openEditor();
    goTo(versionPage);
    host.forgetClosedEditor();
    goTo(docsPage("shop"));
    expect(host.Editor).toBeNull();
    expect(host.keepsEditorOnWayTo(editorPage("shop"))).toBe(false);
  });

  test("DC-01.4 docs opened on their own have no editor", () => {
    const host = new EditorHost(() => docsPage("shop"));
    expect(host.Editor).toBeNull();
    expect(host.openDiagram).toBeNull();
  });
});
