# release-build The release build (#276, DR-05)

DR-05: every published release carries the server binaries for five targets, checked before anything is published: `release.yml` builds the server in release mode with the app embedded, packs each target as `dbtablesketch-<version>-<target>.tar.gz` (`.zip` for Windows), smoke-tests every archive on a runner of its own OS and architecture, then uploads the archives, `SHA256SUMS` and `release-manifest.json`, attests their build provenance (and the Docker image's) and verifies what it uploaded. Publish beta and Publish stable call it. It covers DR-05.1 to DR-05.9 in `docs/plans/acceptance/08-distribution-website.md`.

`docs/plans/08-releases.md` (Workflows, What each channel publishes) sets the shape. It builds on the release workflows (`beta-publish.yml`, `stable-publish.yml`, `scripts/release/`, DR-04) and `docs/plans/archive/docker-image/` (`docker.yml`, which the publish workflows call today for the image tags). WS-07 (`/download/`) reads the manifest later.

The work is four parts. Run each one in its own new session so the context stays small.

## How to start a part

The advisor (the adviser session in the main folder) starts each part in a new session by itself, checks it from these files and moves on until the plan is done.

To start a part by hand, start a new session with one line:

```
Continue release-build part N from docs/plans/tasks/release-build/README.md.
```

The session then:

1. Reads this README (rules, formats, Status, Handoff).
2. Reads `part-NN-*.md` and only the files that part lists under "Read first".
3. Does the steps in order, writes results into the shared files, ticks the part in Status and rewrites Handoff.
4. Stops. It does not start the next part. Its last message starts with `Part N done: <one fact>` or `Part N blocked: <reason>`.

From split-plan-skill a part session needs only its runner checklist, `.claude/skills/split-plan-skill/references/running-a-part.md`.

This plan runs in delivery mode: every session also follows `.claude/skills/split-plan-skill/references/delivery-mode.md`, the section for its role.

## Base

| What | Value | Checked |
|---|---|---|
| Worktree | `worktrees/release-build` (runs beside other independent feature worktrees, owner 2026-12-16) | 2026-12-17 |
| Branch | `feat/release-build` from `origin/develop` at `f9fe5080`; each part pulls it first | 2026-12-17 |
| Commits | `<type>:[#276] summary` | 2026-12-17 |
| Pull request | #790 (draft; part 4 marks it ready) | 2026-12-17 |
| CI | every part | 2026-12-17 |
| Issues | #276 (DR-05); part sub-issues #786 to #789 (label `part`) | 2026-12-17 |
| Criteria | DR-05.1 to DR-05.9 (tests name them; the adviser ticks them at the fold) | 2026-12-17 |

## Rules for every part

- Follow `docs/plans/tasks/README.md`, Every part session (local checks, tests, commits, CI, end report line).
- Commit only to `feat/release-build`, push only to it, after every commit. Never merge, never rewrite history. After each push wait for CI on that commit and read its own check runs (`gh api repos/shibbirweb/dbtablesketch/commits/<sha>/check-runs?per_page=100&filter=latest`) before writing that CI is green. Known flakes, re-run once (`gh run rerun <run> --failed`): PF-01.5, PF-03.1, RL-09.2, SE-04.1, PG-11.2, an apt 403 from `packages.microsoft.com` while installing Playwright's packages, and `rust (macos-latest)` waiting for a runner until it is cancelled. A part that adds or renames a CI job says so in Handoff (the adviser syncs the required checks before the merge).
- Never close or edit the part issues; the adviser closes each once it has checked the part.
- Other feature worktrees run at the same time (update-check, delete-account, source-code-link): stay inside this plan's files; a merge of `develop` into the branch uses `git fetch && git merge origin/develop -m "chore:[#276] merge develop into feat/release-build"`.
- Nothing is ever published from this branch: no real release, tag, asset upload or registry push. The pull request runs `release.yml` only as its dry run (DR-05.9); the publish jobs are checked by the workflow tests that read the YAML.
- Workflow rules as the existing ones (`scripts/release/release-workflows.test.ts` checks them): every action pinned to a full commit hash with its version in a comment, least `permissions` per job, `persist-credentials: false` on checkouts that need no push, no `${{ }}` inside `run:` (pass values through `env:`). The decisions live in tested TypeScript under `scripts/release/`; the YAML only calls them.
- Release builds pass `DBTABLESKETCH_CHANNEL` (the update-check plan's D2, once it is on `develop`) and nothing else secret. No code signing (08-releases.md).
- Scripts are TypeScript run with Bun, with `bun test` unit tests named after the criteria (`test("DR-05.4 ...")`). Never run Playwright locally. Rust only builds in CI here; if a part builds Rust locally, `cargo clean` after.
- No user-visible change until part 4, which adds the `CHANGELOG.md` line. Human-readable names, no em-dash characters, temp files in `~/prefetch/dbtablesketch/release-build/`.

## Shared result files

- `scripts/release/release-assets.ts` (targets, file names, packing, `SHA256SUMS`, the manifest) and its tests; `scripts/release/schemas/release-manifest.schema.json`; `scripts/release/smoke-test-binary.ts`.
- `.github/workflows/release.yml`; `beta-publish.yml`, `stable-publish.yml`, `docker.yml` where they call or attest.
- `scripts/release/release-workflows.test.ts` (the workflow tests).

## Parts

| Part | File | Model | Issue | Output |
|---|---|---|---|---|
| 1 | `part-01-release-assets-script.md` | opus | #786 | `release-assets.ts`: the five targets with their runners, the archive names, packing an archive with the binary, `LICENSE` and `README.md`, `SHA256SUMS`, the manifest and its JSON schema, the tag and version check, all unit-tested (DR-05.1 names, DR-05.3 check, DR-05.4 format, DR-05.6 manifest) |
| 2 | `part-02-build-and-smoke-test.md` | opus | #787 | `release.yml` with its build matrix (release mode, app embedded, musl static on Linux), each archive smoke-tested on its own OS and architecture, the version check before building, run as a dry run on pull requests that change it (DR-05.1, DR-05.2, DR-05.3, DR-05.9) |
| 3 | `part-03-publish-and-verify.md` | opus | #788 | The publish jobs: upload (replacing assets of the same name), `SHA256SUMS` and the manifest, build provenance attestations for the archives and the image, the verify job (`sha256sum -c`, the manifest against the release, `gh attestation verify`), every publish job needing every build and smoke test, only publish jobs logging in (DR-05.4, DR-05.5, DR-05.6, DR-05.8, DR-05.9) |
| 4 | `part-04-publish-workflows-and-ready.md` | opus | #789 | Publish beta and Publish stable call `release.yml` (which calls `docker.yml` for the image tags) for their new release from the tag's commit, a run by hand for an existing tag, the workflow tests, the CHANGELOG line and the pull request ready (DR-05.7, DR-05.8) |

## Status

- [x] Plan drafted 2026-12-17.
- [x] Part 1 Release assets script (DR-05.1, DR-05.3, DR-05.4, DR-05.6), 2026-12-17.
- [x] Part 2 Build and smoke test (DR-05.1, DR-05.2, DR-05.3, DR-05.9), 2026-12-17.
- [x] Part 3 Publish and verify (DR-05.4, DR-05.5, DR-05.6, DR-05.8, DR-05.9), 2026-12-17.
- [ ] Part 4 Publish workflows and ready (DR-05.7, DR-05.8)

## Decisions

- D1 (2026-12-17, adviser): every target builds natively on a runner of its own OS and architecture, and the same job packs and smoke-tests it (no cross-compiling, no `cross` or zig toolchain): Linux `x86_64` on `ubuntu-24.04` and `aarch64` on `ubuntu-24.04-arm`, both `musl` with `musl-tools`; macOS `aarch64` on `macos-15` and `x86_64` on an Intel macOS runner (part 1 checks the current label in GitHub's runner list and records it); Windows on `windows-2025`. Reason: DR-05.2 wants each archive tested on its own OS and architecture, and the server's `ring` needs a C toolchain for its target, which a native runner already has.
- D2 (2026-12-17, adviser): the app (`build:server`) and the WASM modules are built once in a first job and passed to the five build jobs as an artifact, so every binary embeds the same app.
- D3 (2026-12-17, adviser): the manifest's keys are snake case (`version`, `channel`, `release_date`, `docker_image`, `archives[]` with `target`, `os`, `architecture`, `file_name`, `size`, `sha256`), as the repository's other wire formats; the schema lives beside the script and is checked with `ajv` (already a dependency).
- D4 (2026-12-17, part 1): the runner labels, checked in GitHub's hosted runner list (docs.github.com, Standard GitHub-hosted runners for public repositories) on 2026-12-17: Intel macOS is `macos-15-intel` (also `macos-26-intel`), Linux ARM is `ubuntu-24.04-arm`. The five runners are `ubuntu-24.04`, `ubuntu-24.04-arm`, `macos-15-intel`, `macos-15` and `windows-2025`, held in `releaseTargets`.
- D5 (2026-12-17, part 1): archives are packed with the system `tar`, no new dependency: `tar -czf` for the `.tar.gz` targets, and for the Windows `.zip` bsdtar with `-a -c -f` (Windows' own `C:\Windows\System32\tar.exe`, called by full path because Git Bash's GNU `tar` writes no zip). Each target is packed on its own runner (D1), so the zip is only made on Windows; the unit test packs a real zip only where `tar` is bsdtar (macOS), and checks the command everywhere.
- D6 (2026-12-17, adviser): only `release passed` becomes a required check: the build jobs run only on pull requests that change the release files (and on calls), and the gate passes when they are skipped, so other pull requests are never held up by five slow builds. Part 2 agrees.
- D7 (2026-12-17, part 2): the gate rules (`scripts/ci/workflow-gates.ts`) forbid a job-level `if`, so the build jobs are never skipped; they run no-op steps instead. So that no other pull request waits for a macOS or Windows runner, `release-assets.ts plan` writes the matrix with every target's `runner` set to `ubuntu-latest` when nothing builds (`buildMatrix(false)`); the job names stay `release build (<target>)`.
- D8 (2026-12-17, part 2): `release.yml` has `permissions: {}` at the top and `contents: read` on each job, as the other release workflows (the DR-04.1 test wants `{}` at the top), instead of the Code section's top-level `contents: read`. The musl targets link statically by default (`crt-static` is on for `*-linux-musl`), so no `RUSTFLAGS`; the smoke test's `--static` checks it. The cargo step sets `CC_x86_64_unknown_linux_musl` and `CC_aarch64_unknown_linux_musl` to `musl-gcc`, since the `cc` crate would otherwise look for a prefixed `aarch64-linux-musl-gcc` that `musl-tools` may not ship. The tag check runs whenever the binaries build (on a dry run it checks the workspace version against itself).
- D9 (2026-12-17, part 3): a dry run's plan channel is `dev`, which the manifest cannot hold, so `manifest --channel dev` writes the version's own channel (`manifestChannelFor`; the workspace version `0.0.0` gives `stable`). The `publish` job passes `needs.changes.outputs.channel` as it is, so the decision stays in tested TypeScript.
- D10 (2026-12-17, part 3): attestations use `actions/attest-build-provenance` v4.2.2 (`4d101475d8b20a2381f78447822ac1eab6504dd8`), which since v4 wraps `actions/attest`; it needs `id-token: write` and `attestations: write`. Storage records only exist for organization-owned repositories, so the image attestation sets `create-storage-record: false` and no job asks for `artifact-metadata`. `verify` gets `contents: read` and `attestations: read` only (`gh attestation verify` reads, it does not sign), so `publish` is the one writing job in `release.yml`.
- D11 (2026-12-17, part 3): a called workflow's job gets no more permissions than its caller's job, so the `docker` jobs of `beta-publish.yml` and `stable-publish.yml` now also grant `id-token: write` and `attestations: write` for `docker.yml`'s `release-manifest`; without them both publish workflows would be invalid. Part 4's job in `release.yml` that calls `docker.yml` needs the same four permissions (`contents: read`, `packages: write`, `id-token: write`, `attestations: write`).

## Handoff

- Done: part 3 (part 2's notes are in git history, commit `116029ff` and before). `release.yml` gained `publish` (`release publish`, `needs: [changes, app, build]`, `contents: write`, `id-token: write`, `attestations: write`): when the binaries build, it downloads `release-archive-*` into `$RUNNER_TEMP/release-assets`, runs `manifest` then `sums` then `sha256sum -c`, uploads the folder as the artifact `release-assets` (1 day on a dry run, else 7) and prints the dry run; only when `needs.changes.outputs.is_dry_run != 'true'` it attests the five archives (`subject-path: .../dbtablesketch-*`) and runs `gh release upload "$RELEASE_TAG" "$ASSETS_FOLDER"/* --clobber --repo "$GITHUB_REPOSITORY"` (fails when the release does not exist, never creates one). `verify` (`release verify`, `needs: [changes, publish]`, `contents: read`, `attestations: read`): on a dry run one echo; otherwise `gh release download` into `$RUNNER_TEMP/release-download`, `sha256sum -c SHA256SUMS`, `release-assets.ts verify <folder>`, `gh attestation verify` for the `x86_64-unknown-linux-musl` archive and, only when the new `workflow_call` input `verify_image` (boolean, default false) is true, for `oci://ghcr.io/shibbirweb/dbtablesketch:<version>`. `passed.needs` is `[changes, app, build, publish, verify]`. `docker.yml` `release-manifest`: after the platform check, step `image_digest` reads the list's digest (`imagetools inspect --format '{{json .Manifest}}'`), then attests it (`subject-name`, `subject-digest`, `push-to-registry: true`, `create-storage-record: false`), both only on a release that is not a dry run. `release-assets.ts`: `parseSha256Sums`, `releaseAssetProblems({ manifest, sha256Sums, files })`, `releaseFolderProblems(folder)`, CLI `verify <folder>`, `manifestChannelFor` (D9). Tests: 6 new in `release-assets.test.ts` (`describe("checking a release")`), in `release-workflows.test.ts` DR-05.9 narrowed (only `publish` writes in `release.yml`, only `release` and `release-manifest` in `docker.yml`; every login, attest and `gh release`/`gh attestation` step there carries the not-dry-run guard) and new DR-05.8, DR-05.4, DR-05.5 tests, DR-04.1 permissions updated; `scripts/ci/docker-workflow.test.ts` SV-02.1 allows the manifest job's two attestation permissions. Local: `bun test scripts/release scripts/ci` 214 pass; `bun run check` passes except the web typecheck, which needs the WebAssembly modules this worktree has not built (CI builds them). CI on `2ce00bbe`: 39 of 48 checks passed, among them every `release` job (`release changes`, `release app`, all five `release build (<target>)`, `release publish` (wrote the manifest with channel `dev` read as `stable` for `0.0.0`, then `SHA256SUMS`, `sha256sum -c` passed, nothing attested or uploaded), `release verify` (dry run echo), `release passed`). Failed, not caused here: `sql (MySQL 8.4)`, `sql (PostgreSQL 15)`, `sql (PostgreSQL 19)`, `server tests (PostgreSQL 15)` (their service containers could not be pulled: Docker Hub answered `authentication required` and `429 Too Many Requests`), `docker image`, `docker release (linux/amd64)`, `docker release (linux/arm64)` (`setup-buildx-action` could not pull `moby/buildkit` from Docker Hub: `unauthorized: incorrect username or password`), and the `passed` and `docker passed` gates after them. A re-run of the failed jobs (`gh run rerun --failed`, runs 49897246536 and 49897246673) failed the same way at 20:40 UTC; the same jobs passed on `develop` at 19:55 UTC. Re-run them once Docker Hub answers the runners again; none of them reached a step this part changed.
- Left: part 4.
- For part 4: the publish workflows call `release.yml` (which calls `docker.yml`); pass `verify_image: true` once the image is pushed in the same run, give the job in `release.yml` that calls `docker.yml` the four permissions of D11, and the publish workflows' job that calls `release.yml` everything its jobs ask for (`contents: write`, `packages: write`, `id-token: write`, `attestations: write`). The DR-05.9 test's `writingJobs(releaseWorkflow)` expects `["publish"]`; a `docker` caller job in `release.yml` joins that list. A run by hand for an existing tag (`workflow_dispatch` input `tag`, not read yet) is DR-05.8's second half. The image verify has not run anywhere yet.
- CI jobs added: `release publish`, `release verify` (with part 2's `release changes`, `release app`, `release build (<target>)` x5, `release passed`). Only `release passed` should be required (D6); the adviser syncs the required checks before the merge.
- Base drift: `origin/develop` has moved past `f9fe5080` (the update check, #270); not merged into this branch. Part 4 or the adviser can merge `develop`.
- Decisions: D9 (dry-run manifest channel), D10 (attest action, no storage record, verify reads only), D11 (callers' permissions).
- Files: `.github/workflows/release.yml`, `.github/workflows/docker.yml`, `.github/workflows/beta-publish.yml`, `.github/workflows/stable-publish.yml`, `scripts/release/release-assets.ts` and its test, `scripts/release/release-workflows.test.ts`, `scripts/ci/docker-workflow.test.ts`, this README.
- Open questions: none.
