// Replacing the whole document (VH-04.2, VH-04.4; 09-core-interface.md, Operations):
// `document.replace` takes everything but the id from the text of a diagram file, as one undo
// step, upgrades an older format version and refuses a newer one.
import type { Diagram, Operation } from "../../src/index";
import { expect, type ConformanceSession } from "../conformance-session";
import {
  blogDbmlText,
  blogDiagram,
  blogDiagramFromNewerVersion,
  blogDiagramWithEverything,
  decodeDocument,
  encodeDocument,
  sameJson,
  withoutMeta,
} from "../documents";
import type { ConformanceCheck } from "./conformance-check";

const requires = [
  "open",
  "open:dbtablesketch",
  "serialize",
  "serialize:dbtablesketch",
  "apply",
  "undo",
  "redo",
  "op:document.replace",
];

const replaceWith = (document: unknown): Operation => ({
  op: "document.replace",
  json: JSON.stringify(document),
});

const restore = (session: ConformanceSession, document: unknown) =>
  session.call("apply", {
    label: "Restore version",
    merge_key: null,
    ops: [replaceWith(document)],
  });

/** A version that shares users with the blog, lost posts and has its own name and settings. */
function versionDiagram(): Diagram {
  const version = blogDiagram();
  version.name = "Blog before posts";
  version.dialect = "mysql";
  version.settings.relationship_style = "crows_foot";
  version.schema.tables = [
    { ...structuredClone(version.schema.tables[0]!), id: "t-tags", name: "tags", columns: [] },
    version.schema.tables[0]!,
  ];
  version.schema.relationships = [];
  version.layout.tables = {
    "t-tags": { ...version.layout.tables["t-users"]!, x: 700, y: 40 },
    "t-users": { ...version.layout.tables["t-users"]!, x: -300 },
  };
  version.layout.relationships = {};
  return version;
}

export const documentChecks: ConformanceCheck[] = [
  {
    name: "CM-03.7 a diagram keeps its code mode text through edits, undo, redo and saving, a new one has none, and a part exported as JSON goes without it",
    requires: [...requires, "new", "export", "export:json", "op:table.update"],
    covers: { requests: ["open", "serialize", "new", "export"] },
    async run(session) {
      const expectText = async (expected: string | null, when: string) => {
        const { dbml_text: text } = await session.document();
        expect(text === expected, `${when} the text is ${JSON.stringify(text)}`);
      };
      const exportedText = async (scope: "all" | { ids: string[] }) => {
        const file = await session.call("export", { format: "json", scope, options: {} });
        return decodeDocument(file.bytes).dbml_text;
      };
      await session.call("open", {
        bytes: encodeDocument({ ...blogDiagram(), dbml_text: blogDbmlText }),
      });
      await expectText(blogDbmlText, "after opening");
      expect((await exportedText("all")) === blogDbmlText, "the whole export lost the text");
      expect((await exportedText({ ids: ["t-users"] })) === null, "a part was exported with it");
      await session.call("apply", {
        label: "Comment table",
        merge_key: null,
        ops: [{ op: "table.update", id: "t-users", set: { comment: "People" } }],
      });
      await expectText(blogDbmlText, "after an edit");
      await session.call("undo", {});
      await expectText(blogDbmlText, "after undo");
      await session.call("redo", {});
      await expectText(blogDbmlText, "after redo");
      await restore(session, versionDiagram());
      await expectText(null, "after restoring a version without one");
      await session.call("undo", {});
      await expectText(blogDbmlText, "after undoing the restore");
      await session.call("new", { name: "Empty", dialect: "mysql" });
      await expectText(null, "in a new diagram");
    },
  },
  {
    name: "VH-04.2 document.replace takes everything but the diagram's id from the other document as one undo step",
    requires,
    covers: { requests: ["apply", "undo", "redo"], operations: ["document.replace"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagramWithEverything()) });
      const before = await session.document();
      const version = versionDiagram();
      await restore(session, { ...version, id: "d-other" });
      const restored = await session.document();
      expect(
        sameJson(withoutMeta(restored), withoutMeta(version)),
        "the diagram is not the version with the open diagram's id",
      );
      expect(
        restored.meta.created_at === version.meta.created_at,
        "created_at is not the version's",
      );
      expect(
        session.events("history").at(-1)?.undo_label === "Restore version",
        "the step has another label",
      );
      await session.call("undo", {});
      expect(
        sameJson(withoutMeta(await session.document()), withoutMeta(before)),
        "undo did not restore the diagram exactly",
      );
      await session.call("redo", {});
      expect(
        sameJson(withoutMeta(await session.document()), withoutMeta(version)),
        "redo did not give the version again",
      );
    },
  },
  {
    name: "VH-04.2 document.replace announces what went, what came and the index in the diagram's order, and so does its undo",
    requires,
    covers: { requests: ["apply", "undo"], operations: ["document.replace"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagram()) });
      session.clearMessages();
      await restore(session, versionDiagram());
      const replaced = session.events("changed")[0]!;
      expect(
        ["d-blog", "t-users", "c-users-id", "t-posts", "r-user-posts", "t-tags"].every((id) =>
          replaced.ids.includes(id),
        ),
        `ids are ${JSON.stringify(replaced.ids)}`,
      );
      expect(
        replaced.removed.includes("t-posts") &&
          replaced.removed.includes("r-user-posts") &&
          !replaced.removed.includes("t-users") &&
          !replaced.removed.includes("t-tags"),
        `removed is ${JSON.stringify(replaced.removed)}`,
      );
      expect(
        sameJson(
          replaced.index.map((entry) => [entry.id, entry.x]),
          [
            ["t-tags", 700],
            ["t-users", -300],
          ],
        ),
        `index is ${JSON.stringify(replaced.index)}`,
      );
      expect(
        replaced.schema_changed &&
          sameJson(replaced.counts, { tables: 2, columns: 2, relationships: 0 }),
        `counts are ${JSON.stringify(replaced.counts)}`,
      );
      session.clearMessages();
      await session.call("undo", {});
      const undone = session.events("changed")[0]!;
      expect(
        sameJson(undone.removed, ["t-tags"]),
        `undo removed ${JSON.stringify(undone.removed)}`,
      );
      expect(
        sameJson(
          undone.index.map((entry) => entry.id),
          ["t-users", "t-posts"],
        ),
        `the index after undo is ${JSON.stringify(undone.index)}`,
      );
    },
  },
  {
    name: "VH-04.4 document.replace upgrades an older format version and refuses a newer one or a damaged document, changing nothing",
    requires,
    covers: { operations: ["document.replace"], errors: ["unsupported", "parse_error"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagram()) });
      const before = await session.document();
      const refuse = async (document: unknown, code: "unsupported" | "parse_error") => {
        const error = await session.refuse(
          "apply",
          { label: "Restore version", merge_key: null, ops: [replaceWith(document)] },
          code,
        );
        expect(error.details?.op_index === 0, `details are ${JSON.stringify(error.details)}`);
        expect(
          sameJson(await session.document(), before),
          "the refused document changed something",
        );
        return error;
      };
      const newer = await refuse(blogDiagramFromNewerVersion(), "unsupported");
      expect(
        newer.message === "This version was tagged by a newer app.",
        `the message is ${newer.message}`,
      );
      await refuse({ format: "something-else" }, "unsupported");
      await refuse({ ...blogDiagram(), schema: {} }, "parse_error");

      // Version 5 wrote no autosave as null, which version 6 reads as off (DM-03.5).
      await restore(session, { ...versionDiagram(), format_version: 5 });
      const upgraded = await session.document();
      expect(
        upgraded.format_version === before.format_version &&
          upgraded.settings.autosave_seconds === 20 &&
          upgraded.name === "Blog before posts",
        `the upgraded document is version ${upgraded.format_version}`,
      );
    },
  },
];
