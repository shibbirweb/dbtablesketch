// Session requests: new, open, close, serialize, stats and diagram.summary (09-core-interface.md).
import { expect } from "../conformance-session";
import {
  blogDiagram,
  blogDiagramFromNewerVersion,
  blogDiagramWithGroupAndNote,
  decodeDocument,
  encodeDocument,
  sameJson,
} from "../documents";
import type { ConformanceCheck } from "./conformance-check";

const openBlog = ["open", "open:dbtablesketch", "serialize", "serialize:dbtablesketch"];

export const sessionChecks: ConformanceCheck[] = [
  {
    name: "requests that need a diagram fail with no_document before new or open",
    requires: ["apply", "undo", "redo", "serialize", "stats"],
    covers: { errors: ["no_document"] },
    async run(session) {
      await session.refuse(
        "apply",
        {
          label: "Rename table",
          merge_key: null,
          ops: [{ op: "table.update", id: "t-users", set: { name: "accounts" } }],
        },
        "no_document",
      );
      await session.refuse("undo", {}, "no_document");
      await session.refuse("redo", {}, "no_document");
      await session.refuse("serialize", { format: "dbtablesketch" }, "no_document");
      await session.refuse("stats", {}, "no_document");
    },
  },
  {
    name: "new without settings draws lines with crow's foot ends, as the design preview does (RL-10)",
    requires: ["new", "serialize", "serialize:dbtablesketch"],
    covers: { requests: ["new"] },
    async run(session) {
      await session.call("new", { name: "Shop", dialect: "postgresql" });
      const document = await session.document();
      expect(
        document.settings.relationship_style === "crows_foot",
        `relationship_style is ${document.settings.relationship_style}`,
      );
    },
  },
  {
    name: "new starts an empty diagram in our file format with the dialect's defaults",
    requires: ["new", "serialize", "serialize:dbtablesketch"],
    covers: { requests: ["new", "serialize"] },
    async run(session) {
      const { document_id: documentId } = await session.call("new", {
        name: "Shop",
        dialect: "mysql",
        settings: { relationship_style: "crows_foot" },
      });
      const document = await session.document();
      expect(document.format === "dbtablesketch", `format is ${document.format}`);
      expect(document.format_version === 7, `format_version is ${document.format_version}`);
      expect(document.id === documentId, "the document id is not the one new returned");
      expect(document.name === "Shop" && document.dialect === "mysql", "name or dialect is wrong");
      expect(
        document.settings.relationship_style === "crows_foot",
        "the given settings were not kept",
      );
      expect(
        sameJson(document.settings.default_column_type, {
          name: "bigint",
          params: [],
          array_dims: 0,
        }),
        `default_column_type is ${JSON.stringify(document.settings.default_column_type)}`,
      );
      // DM-03.4: autosave is on for a new diagram, at least every 20 seconds.
      expect(
        document.settings.autosave_seconds === 20,
        `autosave_seconds is ${String(document.settings.autosave_seconds)}`,
      );
      expect(
        document.schema.tables.length === 0 && document.schema.relationships.length === 0,
        "a new diagram is not empty",
      );
    },
  },
  {
    name: "new refuses an unknown dialect with invalid_request",
    requires: ["new"],
    covers: { errors: ["invalid_request"] },
    async run(session) {
      await session.refuse(
        "new",
        { name: "Shop", dialect: "oracle" as "mysql" },
        "invalid_request",
      );
    },
  },
  {
    name: "open reads our file, and saving it twice gives the same bytes",
    requires: openBlog,
    covers: { requests: ["open", "serialize"] },
    async run(session) {
      const opened = await session.call("open", { bytes: encodeDocument(blogDiagram()) });
      expect(opened.document_id === "d-blog", `document_id is ${opened.document_id}`);
      expect(!opened.read_only, "a current file opened read-only");
      expect(opened.warnings.length === 0, `warnings: ${opened.warnings.join("; ")}`);
      const first = await session.call("serialize", { format: "dbtablesketch" });
      const firstText = new TextDecoder().decode(first.bytes);
      expect(sameJson(decodeDocument(first.bytes), blogDiagram()), "the saved diagram differs");
      await session.call("open", { bytes: first.bytes });
      const second = await session.call("serialize", { format: "dbtablesketch" });
      expect(
        new TextDecoder().decode(second.bytes) === firstText,
        "saving the reopened file gave different bytes",
      );
    },
  },
  {
    name: "open refuses bytes that are not JSON with parse_error",
    requires: ["open"],
    covers: { errors: ["parse_error"] },
    async run(session) {
      const bytes = new TextEncoder().encode("{ not json").buffer as ArrayBuffer;
      await session.refuse("open", { bytes }, "parse_error");
    },
  },
  {
    name: "open refuses a diagram file that breaks the format with parse_error",
    requires: ["open", "open:dbtablesketch"],
    covers: { errors: ["parse_error"] },
    async run(session) {
      const broken = { ...blogDiagram(), name: 42 };
      await session.refuse("open", { bytes: encodeDocument(broken) }, "parse_error");
    },
  },
  {
    name: "serialize clears dirty, and the next change sets it again",
    requires: [...openBlog, "apply", "op:table.update"],
    covers: { requests: ["serialize", "apply"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagram()) });
      const rename = (name: string) =>
        session.call("apply", {
          label: "Rename table",
          merge_key: null,
          ops: [{ op: "table.update", id: "t-users", set: { name } }],
        });
      session.clearMessages();
      await rename("accounts");
      expect(session.events("dirty").at(-1)?.dirty === true, "a change did not set dirty");
      session.clearMessages();
      await session.call("serialize", { format: "dbtablesketch" });
      expect(session.events("dirty").at(-1)?.dirty === false, "serialize did not clear dirty");
      session.clearMessages();
      await rename("members");
      expect(session.events("dirty").at(-1)?.dirty === true, "the next change did not set dirty");
    },
  },
  {
    name: "serialize with mark_saved false returns the bytes for a draft and leaves dirty set",
    requires: [...openBlog, "apply", "op:table.update"],
    covers: { requests: ["serialize"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagram()) });
      await session.call("apply", {
        label: "Rename table",
        merge_key: null,
        ops: [{ op: "table.update", id: "t-users", set: { name: "accounts" } }],
      });
      session.clearMessages();
      const draft = await session.call("serialize", { format: "dbtablesketch", mark_saved: false });
      expect(
        decodeDocument(draft.bytes).schema.tables[0]?.name === "accounts",
        "the draft does not hold the change",
      );
      expect(session.events("dirty").length === 0, "a draft changed the dirty state");
      await session.call("serialize", { format: "dbtablesketch" });
      expect(session.events("dirty").at(-1)?.dirty === false, "the real save did not clear dirty");
    },
  },
  {
    name: "stats counts tables, columns and relationships",
    requires: ["open", "open:dbtablesketch", "stats"],
    covers: { requests: ["stats"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagram()) });
      const stats = await session.call("stats", {});
      expect(
        stats.tables === 2 && stats.columns === 4 && stats.relationships === 1,
        `stats are ${JSON.stringify(stats)}`,
      );
      expect(stats.revision === 0, `a freshly opened diagram is at revision ${stats.revision}`);
    },
  },
  {
    name: "diagram.summary gives the name, dialect, read-only state and object counts, and follows renames",
    requires: [
      "open",
      "open:dbtablesketch",
      "diagram.summary",
      "apply",
      "op:diagram.update",
      "op:settings.update",
    ],
    covers: { requests: ["diagram.summary"], errors: ["no_document"] },
    async run(session) {
      await session.refuse("diagram.summary", {}, "no_document");
      await session.call("open", { bytes: encodeDocument(blogDiagramWithGroupAndNote()) });
      const summary = await session.call("diagram.summary", {});
      expect(
        sameJson(summary, {
          document_id: "d-blog",
          name: "Blog",
          dialect: "postgresql",
          relationship_style: "labels",
          default_column_type: { name: "bigint", params: [], array_dims: 0 },
          autosave_seconds: null,
          comments_collapsed: false,
          read_only: false,
          tables: 2,
          columns: 4,
          relationships: 1,
          groups: 1,
          notes: 1,
        }),
        `summary is ${JSON.stringify(summary)}`,
      );
      await session.call("apply", {
        label: "Rename diagram",
        merge_key: null,
        ops: [{ op: "diagram.update", set: { name: "Journal" } }],
      });
      const renamed = await session.call("diagram.summary", {});
      expect(renamed.name === "Journal", `the name after a rename is ${renamed.name}`);
      // DM-05.5: the summary follows Table comments collapsed, so the editor opens with it.
      await session.call("apply", {
        label: "Diagram settings",
        merge_key: null,
        ops: [{ op: "settings.update", set: { comments_collapsed: true } }],
      });
      const collapsed = await session.call("diagram.summary", {});
      expect(
        collapsed.comments_collapsed,
        `comments_collapsed after the update is ${String(collapsed.comments_collapsed)}`,
      );
      await session.call("open", { bytes: encodeDocument(blogDiagramFromNewerVersion()) });
      expect(
        (await session.call("diagram.summary", {})).read_only,
        "a newer file is not read-only",
      );
    },
  },
  {
    name: "close ends the session, so later requests fail with no_document",
    requires: ["open", "open:dbtablesketch", "close", "stats"],
    covers: { requests: ["close"], errors: ["no_document"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagram()) });
      await session.call("close", {});
      await session.refuse("stats", {}, "no_document");
    },
  },
];
