// A diagram from a newer format_version opens read-only: viewing works, but nothing may change or
// overwrite it (09-core-interface.md, Session requests; CR-06.3, PG-09.4).
import { expect } from "../conformance-session";
import { blogDiagramFromNewerVersion, encodeDocument } from "../documents";
import type { ConformanceCheck } from "./conformance-check";

export const readOnlyChecks: ConformanceCheck[] = [
  {
    name: "a newer format_version opens read-only with a warning; apply, undo, redo and serialize fail with unsupported",
    requires: ["open", "open:dbtablesketch", "apply", "undo", "redo", "serialize", "stats"],
    covers: { requests: ["open"], errors: ["unsupported"] },
    async run(session) {
      const opened = await session.call("open", {
        bytes: encodeDocument(blogDiagramFromNewerVersion()),
      });
      expect(opened.read_only, "the newer file did not open read-only");
      expect(opened.warnings.length > 0, "the newer file opened without a warning");
      await session.refuse(
        "apply",
        {
          label: "Rename",
          merge_key: null,
          ops: [{ op: "table.update", id: "t-users", set: { name: "x" } }],
        },
        "unsupported",
      );
      await session.refuse("undo", {}, "unsupported");
      await session.refuse("redo", {}, "unsupported");
      await session.refuse("serialize", { format: "dbtablesketch" }, "unsupported");
      const stats = await session.call("stats", {});
      expect(stats.tables === 2, "a read-only diagram cannot be viewed");
    },
  },
];
