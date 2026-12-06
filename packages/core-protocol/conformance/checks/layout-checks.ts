// Reset all positions (CV-05.2, 09-core-interface.md, Tools): layout.auto moves every table as
// one undoable change. The TypeScript core lays out scope "all" only and refuses ids.
import { expect } from "../conformance-session";
import { blogDiagram, encodeDocument, sameJson } from "../documents";
import type { ConformanceCheck } from "./conformance-check";

export const layoutChecks: ConformanceCheck[] = [
  {
    name: "layout.auto lays every table out as one change; undo restores every position, redo applies it again, and scope ids is refused with unsupported",
    requires: [
      "open",
      "open:dbtablesketch",
      "serialize",
      "serialize:dbtablesketch",
      "apply",
      "op:layout.move",
      "undo",
      "redo",
      "layout.auto",
    ],
    covers: { requests: ["layout.auto"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagram()) });
      // Put users far from where any layout would place it, so the reset must move it.
      await session.call("apply", {
        label: "Move",
        merge_key: null,
        ops: [{ op: "layout.move", moves: [{ id: "t-users", x: 5000, y: 5000 }] }],
      });
      const before = await session.document();
      await session.call("layout.auto", { scope: "all", label: "Reset all positions" });
      const after = await session.document();
      expect(after.layout.tables["t-users"]?.x !== 5000, "layout.auto did not move users");
      expect(
        Object.values(after.layout.tables).every(
          (place) => Number.isInteger(place.x) && Number.isInteger(place.y),
        ),
        "layout.auto left a position that is not a whole number",
      );
      await session.call("undo", {});
      expect(
        sameJson((await session.document()).layout, before.layout),
        "one undo did not restore every position",
      );
      await session.call("redo", {});
      expect(
        sameJson((await session.document()).layout, after.layout),
        "redo did not lay the tables out again",
      );
      await session.refuse(
        "layout.auto",
        { scope: { ids: ["t-users"] }, label: "Reset" },
        "unsupported",
      );
    },
  },
];
