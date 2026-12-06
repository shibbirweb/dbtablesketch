# Part 2: Conformance coverage

## Goal

The conformance suite covers every Phase 1 request, operation and error code (CR-05.1): a new check for `layout.auto`, and a coverage test that fails when a Phase 1 request, operation or error code has no check. The suite runs against the TypeScript core in its Web Worker with nothing skipped (CR-05.2). No app changes.

## Read first

- `README.md` (D7).
- `docs/plans/acceptance/07-platform.md` lines 25 to 31 (CR-05).
- `packages/core-protocol/conformance/checks/conformance-check.ts`, `conformance/harness.ts` lines 80 to 110.
- `packages/core-protocol/conformance/checks/editing-checks.ts` (one check to copy, named in Code).
- `apps/web/src/lib/core/core-worker.test.ts` lines 1 to 30.

## Known facts

- On `a22ed92` (2026-12-06) `conformanceCoverage()` misses requests `layout.auto`, `diff`, `dbml.get`, `dbml.edit` and error `internal`; every one of the 48 operations is covered (29 requests, 10 error codes in total).
- `layout.auto` is implemented in `apps/web/src/lib/core/ts-core/requests/tool-requests.ts:25`; the TypeScript core refuses scope `{ ids }` with `unsupported` (`09-core-interface.md:467`).
- `core-worker.test.ts:17` to `:24` runs every conformance check in a real worker (title `CR-02.1 ...`) and expects no result other than passed.
- The TypeScript core reports its capabilities from its registries (`ts-core/requests/index.ts:23`), so `layout.auto` and `op:layout.move` are reported; `layout.move` takes `{ moves: [{ id, x, y }] }` (`src/operations.ts:104`); the blog diagram's tables are `t-users` and `t-posts` (`conformance/documents.ts:45`, `:64`).

## Code

- Files:
  - `packages/core-protocol/conformance/checks/layout-checks.ts` (new): `export const layoutChecks: ConformanceCheck[]` with one check.
  - `packages/core-protocol/conformance/checks/index.ts`: import `layoutChecks` and add `...layoutChecks` after `...viewingChecks`.
  - `packages/core-protocol/conformance/harness.ts`: export `phaseOneExceptions` and `missingPhaseOneCoverage()` (below) next to `conformanceCoverage`.
  - `packages/core-protocol/conformance/index.ts`: export both if the file re-exports the harness by name (check with `grep -n harness packages/core-protocol/conformance/index.ts`).
  - `packages/core-protocol/conformance/conformance.test.ts`: one new test.
  - `apps/web/src/lib/core/core-worker.test.ts`: one new test after the first.
- Names: check name `"layout.auto lays every table out as one change; undo restores every position, redo applies it again, and scope ids is refused with unsupported"`; constants `phaseOneExceptions`; function `missingPhaseOneCoverage(checks = conformanceChecks)`; tests `CR-05.1 the checks cover every Phase 1 request, operation and error code` (conformance.test.ts) and `CR-05.2 the TypeScript core passes every conformance check in a Web Worker and skips none` (core-worker.test.ts).
- Pattern to copy: `checks/read-only-checks.ts` (file shape, `session.call`, `session.refuse`), `checks/editing-checks.ts:14` to `:22` (`editing` capabilities, `apply`, `openBlog`), `checks/operation-checks.ts:735` to `:760` (undo and redo with `sameJson`), `core-worker.test.ts:17` to `:24` (running the suite in a worker).

```ts
// checks/layout-checks.ts
// Reset all positions (CV-05.2, 09-core-interface.md, Tools): layout.auto moves every table as
// one undoable change. The TypeScript core lays out scope "all" only and refuses ids.
import { expect } from "../conformance-session";
import { blogDiagram, encodeDocument, sameJson } from "../documents";
import type { ConformanceCheck } from "./conformance-check";

export const layoutChecks: ConformanceCheck[] = [
  {
    name: "layout.auto lays every table out as one change; undo restores every position, redo applies it again, and scope ids is refused with unsupported",
    requires: ["open", "open:dbtablesketch", "serialize", "serialize:dbtablesketch", "apply", "op:layout.move", "undo", "redo", "layout.auto"],
    covers: { requests: ["layout.auto"] },
    async run(session) {
      await session.call("open", { bytes: encodeDocument(blogDiagram()) });
      // Put users far from where any layout would place it, so the reset must move it.
      await session.call("apply", { label: "Move", merge_key: null, ops: [{ op: "layout.move", moves: [{ id: "t-users", x: 5000, y: 5000 }] }] });
      const before = await session.document();
      await session.call("layout.auto", { scope: "all", label: "Reset all positions" });
      const after = await session.document();
      expect(after.layout.tables["t-users"]?.x !== 5000, "layout.auto did not move users");
      expect(Object.values(after.layout.tables).every((place) => Number.isInteger(place.x) && Number.isInteger(place.y)), "layout.auto left a position that is not a whole number");
      await session.call("undo", {});
      expect(sameJson((await session.document()).layout, before.layout), "one undo did not restore every position");
      await session.call("redo", {});
      expect(sameJson((await session.document()).layout, after.layout), "redo did not lay the tables out again");
      await session.refuse("layout.auto", { scope: { ids: ["t-users"] }, label: "Reset" }, "unsupported");
    },
  },
];

// harness.ts
/** Requests and error codes outside Phase 1, which the checks need not cover (D7 of the core handoff plan). */
export const phaseOneExceptions = {
  requests: ["diff", "dbml.get", "dbml.edit"] as RequestType[], // version compare (VH-05) and Code mode, Phase 2
  errors: ["internal"] as ErrorCode[], // no request causes it on purpose
};

/** What no check covers, leaving out phaseOneExceptions (CR-05.1). Empty when the suite is complete. */
export function missingPhaseOneCoverage(checks: readonly ConformanceCheck[] = conformanceChecks) {
  const coverage = conformanceCoverage(checks);
  return {
    requests: requestTypes.filter((request) => !coverage.requests.has(request) && !phaseOneExceptions.requests.includes(request)),
    operations: operationTypes.filter((operation) => !coverage.operations.has(operation)),
    errors: errorCodes.filter((error) => !coverage.errors.has(error) && !phaseOneExceptions.errors.includes(error)),
  };
}
// (import requestTypes, operationTypes and errorCodes from "../src/index" with the existing imports)

// conformance.test.ts
test("CR-05.1 the checks cover every Phase 1 request, operation and error code", () => {
  expect(missingPhaseOneCoverage()).toEqual({ requests: [], operations: [], errors: [] });
  // A check that is taken away shows up as missing.
  const withoutLayout = conformanceChecks.filter((check) => !check.covers.requests?.includes("layout.auto"));
  expect(missingPhaseOneCoverage(withoutLayout).requests).toEqual(["layout.auto"]);
});

// core-worker.test.ts
test("CR-05.2 the TypeScript core passes every conformance check in a Web Worker and skips none", async () => {
  const results = await runConformance(() => workerTransport(startWorker()), { timeoutMilliseconds: 5000 });
  expect(results.filter((result) => result.status === "skipped").map((result) => result.name)).toEqual([]);
  expect(results.filter((result) => result.status === "failed")).toEqual([]);
  expect(results).toHaveLength(conformanceChecks.length);
}, 30_000);
```

## Steps

1. `git pull` on `feat/core-handoff`.
2. Add `layout-checks.ts` and list it in `checks/index.ts`, as in Code.
3. Add `phaseOneExceptions` and `missingPhaseOneCoverage` to `harness.ts`, the CR-05.1 test to `conformance.test.ts` and the CR-05.2 test to `core-worker.test.ts`, as in Code.
4. Run `cd packages/core-protocol && bunx --bun vitest run`, `cd apps/web && bunx --bun vitest run src/lib/core`, and `bun run check`.
5. Commit (`test:[#254] the conformance suite covers every Phase 1 request, layout.auto checked`) with Status and Handoff, push, wait for CI.

## Done when

- The CR-05.1 test passes, including its own check that a removed check shows up as missing.
- The CR-05.2 test passes in a real worker with no check skipped; CI on the head commit passes.

## Review before ending

- `missingPhaseOneCoverage()` returns empty lists and the new check passes against the TypeScript core in the worker.
- Tick this part in README Status and rewrite README Handoff.
