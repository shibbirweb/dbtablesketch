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
- [ ] Part 2 Build and smoke test (DR-05.1, DR-05.2, DR-05.3, DR-05.9)
- [ ] Part 3 Publish and verify (DR-05.4, DR-05.5, DR-05.6, DR-05.8, DR-05.9)
- [ ] Part 4 Publish workflows and ready (DR-05.7, DR-05.8)

## Decisions

- D1 (2026-12-17, adviser): every target builds natively on a runner of its own OS and architecture, and the same job packs and smoke-tests it (no cross-compiling, no `cross` or zig toolchain): Linux `x86_64` on `ubuntu-24.04` and `aarch64` on `ubuntu-24.04-arm`, both `musl` with `musl-tools`; macOS `aarch64` on `macos-15` and `x86_64` on an Intel macOS runner (part 1 checks the current label in GitHub's runner list and records it); Windows on `windows-2025`. Reason: DR-05.2 wants each archive tested on its own OS and architecture, and the server's `ring` needs a C toolchain for its target, which a native runner already has.
- D2 (2026-12-17, adviser): the app (`build:server`) and the WASM modules are built once in a first job and passed to the five build jobs as an artifact, so every binary embeds the same app.
- D3 (2026-12-17, adviser): the manifest's keys are snake case (`version`, `channel`, `release_date`, `docker_image`, `archives[]` with `target`, `os`, `architecture`, `file_name`, `size`, `sha256`), as the repository's other wire formats; the schema lives beside the script and is checked with `ajv` (already a dependency).
- D4 (2026-12-17, part 1): the runner labels, checked in GitHub's hosted runner list (docs.github.com, Standard GitHub-hosted runners for public repositories) on 2026-12-17: Intel macOS is `macos-15-intel` (also `macos-26-intel`), Linux ARM is `ubuntu-24.04-arm`. The five runners are `ubuntu-24.04`, `ubuntu-24.04-arm`, `macos-15-intel`, `macos-15` and `windows-2025`, held in `releaseTargets`.
- D5 (2026-12-17, part 1): archives are packed with the system `tar`, no new dependency: `tar -czf` for the `.tar.gz` targets, and for the Windows `.zip` bsdtar with `-a -c -f` (Windows' own `C:\Windows\System32\tar.exe`, called by full path because Git Bash's GNU `tar` writes no zip). Each target is packed on its own runner (D1), so the zip is only made on Windows; the unit test packs a real zip only where `tar` is bsdtar (macOS), and checks the command everywhere.
- D6 (2026-12-17, adviser): only `release passed` becomes a required check: the build jobs run only on pull requests that change the release files (and on calls), and the gate passes when they are skipped, so other pull requests are never held up by five slow builds.

## Handoff

- Done: part 1. `scripts/release/release-assets.ts` with `releaseTargets` (the five targets with `target`, `os`, `architecture`, `runner`, `archiveFormat`, `binaryName`), `archiveFileName`, `tagVersionProblem`, `sha256SumsText`, `releaseManifest`, `manifestProblems` (the schema, then names, channel, image and one record per target), `archiveCommand`, `packArchive`, `writeSha256Sums`, `writeReleaseManifest`; `scripts/release/schemas/release-manifest.schema.json` (draft 2020-12, read with `ajv/dist/2020`); 10 tests in `scripts/release/release-assets.test.ts` (DR-05.1, DR-05.3, DR-05.4, DR-05.6) passing locally. No CI job added or renamed.
- Left: parts 2 to 4; part 2 next.
- For part 2 (the CLI, from the repository root):
  - `bun scripts/release/release-assets.ts targets` prints `{"include":[...]}` and appends `matrix=<that json>` to `GITHUB_OUTPUT`; use `fromJSON(needs.<job>.outputs.matrix)`, keys `matrix.target`, `matrix.runner`, `matrix.os`, `matrix.architecture`, `matrix.archiveFormat`, `matrix.binaryName`.
  - `check-tag <tag>` exits 1 with the problem unless the tag is `v` plus the root `Cargo.toml` version.
  - `pack <target> <binary> <out-folder> --version <version>` prints the archive's absolute path; the binary is renamed to `dbtablesketch` (`dbtablesketch.exe`) inside, with `LICENSE` and `README.md`, all at the top. On Windows it calls `System32\tar.exe` itself, so any shell works.
  - `manifest <folder> --version <v> --channel <beta|stable> --date <YYYY-MM-DD>` needs all five archives in the folder (fails naming the missing one) and writes `release-manifest.json`; then `sums <folder>` writes `SHA256SUMS` for every other file, so run `manifest` before `sums` (part 3).
- Decisions: D4 (runner labels), D5 (packing with the system tar).
- Files: `scripts/release/release-assets.ts`, `scripts/release/release-assets.test.ts`, `scripts/release/schemas/release-manifest.schema.json`, this README.
- Open questions: none.
