# Part 3: Workstreams W6 to W10

## Goal

Add `findings.md` rows for W6 (roadmap checks), W7 (core protocol package), W8 (app and UI skeletons), W9 (website skeleton and Pages deploy), W10 (rulesets and settings), Criteria and New dependencies, `12-phase-0.md:262` to `:525`.

## Read first

- `README.md` (rules, the findings row format) and Handoff from part 2 (the next free ID).
- `docs/plans/12-phase-0.md` lines 262 to 525.
- `findings.md` (to continue its IDs and not repeat earlier rows).

## Known facts

- Part 1 checked the ruleset, default branch, merge settings and required checks for the done-when bullets (R02, R03) and listed every workstream pull request (R15); W10's rows add only what W10 promises beyond them. Part 2 (R19 to R45) covers the W3 job table (R31 to R33), the JUnit reports (R37, a gap), the `pr` check (R38, a gap) and the core crate (R28); refer to their IDs instead of repeating them. Next free ID: R46.
- The website moved from Svelte to Next.js with Fumadocs on 2026-11-30 (D16), so W9 and the website row of New dependencies (`mdsvex`, `pagefind`, `shiki`) are expected drift. The doc already says so above W9's settled details (`12-phase-0.md`, "the website was rebuilt with Next.js and Fumadocs"); do not flag what it already notes.
- Checked by the adviser on `develop` at `d8252ae` (2026-12-10): `scripts/roadmap/` has `plan.ts`, `plan.test.ts`, `sync.ts`, `sync.test.ts`, `fake-gh.ts`; `packages/` holds `core-protocol`, `file-format` and `ui`; `website/package.json` has `next` 16.4.6 and `fumadocs-core`, `fumadocs-mdx`, `fumadocs-ui`; `website/public/app-redirect.js` exists; `Bun.YAML.parse` is used in `scripts/ci/workflow-gates.ts:52` (the YAML "(verify)" row). `apps/web` has a `vitest.config.ts`.
- Line `12-phase-0.md:506` has the range "DR-07.1 to DR-07.3", the same drift as R16 (DR-07.4 since #360).
- Never run `scripts/roadmap/sync.ts`, `scripts/ci/repo-settings.ts --apply` or `sync-required-checks.ts --apply`.

## Code

No code. Checks, one row each (or one grouped row where they share a cause), in the doc's order:

- W6 (`:262` to `:293`)
  1. `bun scripts/roadmap/plan.ts --check` passes; the failure rules (`grep -n "duplicate\|area\|Not building" scripts/roadmap/plan.ts | head -20`); `bun test scripts/roadmap/` (unit tests for parsing, phase ranges, short titles; the twice-run test in `sync.test.ts`).
  2. `runSync()` with the `gh` runner, paths, dry run and pause (`grep -n "export async function runSync\|dryRun\|pause" scripts/roadmap/sync.ts | head`); `fake-gh.ts` records changing calls.
  3. The real sync stays manual: `grep -n "sync.ts" .github/workflows/*.yml` prints nothing; the `roadmap` job runs `plan.ts --check` (`grep -n "plan.ts" .github/workflows/ci.yml`).
  4. Board Status follows the acceptance table (#278, DR-07.4): `grep -n "Accepted\|In Progress\|Todo" scripts/roadmap/sync.ts | head`.
- W7 (`:295` to `:330`)
  5. `packages/core-protocol`: the map types and name lists (`grep -n "RequestMap\|OperationMap\|EventMap" packages/core-protocol/src/*.ts | head`), the `Exact` check (`exact.ts`), the test that compares the lists with `09-core-interface.md` (`grep -n "09-core-interface" packages/core-protocol/src/*.test.ts`). Run `cd packages/core-protocol && bunx --bun vitest run` (small, allowed).
  6. The conformance harness and its `Transport`: where it lives and what it runs against now (`grep -rln "Transport" packages apps/web/src --include=*.ts | head`; does it run against the TypeScript core worker yet, as the doc expected in Phase 1?). `core: "stub"`: `grep -rn "\"stub\"" packages/core-protocol/src | head -3`.
  7. Two TypeScript configs (`ls packages/core-protocol/tsconfig*`); `ts-rs` is Phase 1b (holds while `crates/` has only the core).
  8. Root `test` and `typecheck` through `bun run --filter` (`package.json:17`, `:19`) and the `suite > title` matching (`grep -n "suite\|>" scripts/acceptance.ts | head`); refer to part 2's R44 and R45 for the job.
- W8 (`:332` to `:381`)
  9. `packages/ui`: Tailwind v4, the five components, `mode-watcher`, Lucide (`ls packages/ui/src/lib/components/ui`, `grep -n "tailwindcss\|mode-watcher\|lucide\|bits-ui" packages/ui/package.json`). More components now is not drift unless the doc says "only".
  10. `apps/web`: `adapter-static`, `ssr = false`, fallback page, `?route=` restore, `PUBLIC_BASE_PATH`, `PUBLIC_APP_MODE` (`grep -n "adapter\|fallback\|PUBLIC_BASE_PATH\|PUBLIC_APP_MODE\|relative" apps/web/vite.config.ts`, `grep -rn "ssr\|route=" apps/web/src/routes/+layout.ts apps/web/src/routes/+layout.svelte 2>/dev/null | head`). The shell's "coming soon" editor area is now the editor: drift wording.
  11. The `e2e` job: one smoke test then, five shards now (part 2's R32; refer to it).
  12. Settled details: `#lib` imports (`grep -n "\"#lib" apps/web/package.json`), the UI alias (`grep -n "@dbtablesketch/ui" apps/web/vite.config.ts`), `/d/[id]` (`ls apps/web/src/routes/d`), `runed` and `svelte-toolbelt` in `scripts/ci/license-exceptions.json`, "Vitest is not used in `apps/web` yet" (now it is: drift).
- W9 (`:383` to `:448`) and "Website rebuilt" (`:477` onwards)
  13. Files: `docs/wiki/index.md`, `docs/wiki/getting-started.md`, `scripts/build-pages-site.ts` (`grep -n "NEXT_PUBLIC_BASE_PATH\|out/app\|app/" scripts/build-pages-site.ts | head`), the `/changelog/` page (`ls website/app`), search (Fumadocs static search instead of Pagefind: the doc's rebuilt section says so).
  14. The 404 redirect: `website/public/app-redirect.js` and the root layout loading it without `async` (`grep -rn "app-redirect" website/app | head`).
  15. `website.yml`: builds on pull requests, deploys on pushes to `develop` and by hand, jobs named `website ...`, no job-level `if` (part 1's R03 for the gate); Playwright on the built artifact and live (`grep -n "SITE_URL\|serve-pages-site" website.yml website/playwright.config.ts .github/workflows/website.yml 2>/dev/null | head`).
  16. `changes` script's `website` area (`grep -n "website" scripts/ci/changes.ts | head`).
  17. Rebuilt section: static export (`grep -n "output" website/next.config.mjs`), wiki pages with no `# H1` (`grep -ln "^# " docs/wiki/*.md` prints nothing), `components/mdx.tsx` exists, axe tags `wcag2a`/`wcag2aa` in the website tests (`grep -rn "wcag2a" website/tests | head -3`), changelog tests name WS-06.1 (`grep -rn "WS-06.1" website | grep -v node_modules | head -3`).
- W10 (`:450` to `:475` and `:500` onwards, settled details)
  18. The opening bullets promise two rulesets ("Core protection: develop" and "Core protection: main"); the settled details say one, "Core Protection" (R02). Decide drift wording for the opening bullets.
  19. Merge commit title and body: read through GraphQL (allowed in this part although `gh api graphql` sends a POST): `gh api graphql -f query='{repository(owner:"shibbirweb",name:"dbtablesketch"){mergeCommitAllowed squashMergeAllowed rebaseMergeAllowed mergeCommitTitle mergeCommitMessage}}'`.
  20. Scripts: `grep -n "\-\-apply" scripts/ci/repo-settings.ts scripts/ci/sync-required-checks.ts | head`; `bun test scripts/ci/repo-settings.test.ts` (live tests skip locally without `CHECK_REPOSITORY_SETTINGS`); `test.if` support (`grep -n "test.if\|\.if(" scripts/acceptance.ts | head -3`).
  21. `main` has had no pull requests: `gh pr list --base main --state all --json number --jq length`.
  22. CI gets no write token: `grep -n "secrets\.\|permissions:" .github/workflows/*.yml | head -20`.
- Criteria (`:503` to `:511`)
  23. `DR-07.1 to DR-07.3` at `:506` (fact above): drift, same edit as R16.
- New dependencies (`:513` to `:525`)
  24. Rust: none (refer to part 2's R28).
  25. App and UI list against `apps/web/package.json` and `packages/ui/package.json` (`grep -n "\"svelte\"\|@sveltejs\|vite\"\|tailwind\|bits-ui\|mode-watcher\|lucide\|sonner\|clsx\|tw-animate" apps/web/package.json packages/ui/package.json`).
  26. Website row: now `next`, `fumadocs-*` and what else `website/package.json` lists; `mdsvex`, `pagefind`, `shiki` gone (`grep -n "mdsvex\|pagefind\|shiki" website/package.json`). Drift.
  27. Tooling row: `vitest`, `@playwright/test`, `@axe-core/playwright`, `ajv`, `ajv-formats`, `ls scripts/ci/schemas`.
  28. CI tools: `cargo2junit` or `cargo-nextest` not used (part 2's R37); `links.ts` instead of `lychee` holds.
  29. YAML: `Bun.YAML` (fact above), so the "(verify)" resolves: drift.
  30. Licenses: `bun scripts/ci/licenses.ts` passes.

- Pattern to copy: the rows parts 1 and 2 wrote in `findings.md`.

## Steps

1. `git pull` on `docs/phase-0-review`.
2. Follow the Code section; write each row as soon as its check is done (clean stop point: after the last W8 row).
3. `bun scripts/ci/no-em-dash.ts`, `bun run format:check`.
4. Tick this part in Status and rewrite Handoff, commit, push, wait for CI and fix what this part broke.

## Done when

- Every promise in W6 to W10, Criteria and New dependencies is in a row with evidence, Kind and Action.
- CI passes on the head commit.

## Review before ending

- Re-run two of the checks and compare with the rows.
- Tick this part in README Status and rewrite README Handoff.
