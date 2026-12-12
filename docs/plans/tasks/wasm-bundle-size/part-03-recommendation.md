# Part 3: Recommendation for D11

## Goal

`findings.md` ends with the split boundary (keep `core.wasm` and a prefetched `import.wasm`, or another), the release profile and `wasm-opt` choice, the tools to pin, whether the live site and GitHub Pages compress `.wasm` responses and with which content type, the WASM size budgets to add to `performance-budgets.json` (PF-03.2), what CR-04 must build in (the stack guard part 1 found), and the exact wording proposed for D10's static mode lines and D11.

## Read first

- `README.md` (rules, D1 to D4) and the Handoff.
- `findings.md`, all of it (Import module, Core module).
- `docs/plans/04-decisions.md` lines 196 to 262 (D10 static mode: `instantiateStreaming`, content type, "Keep WASM small", "Verify whether Pages compresses"; D11: the split and the targets).
- `docs/plans/10-architecture.md` lines 150 to 210 (`crates/dbtablesketch-wasm/`, built twice with cargo features) and lines 245 to 255 (the frontend's WASM loader).
- `performance-budgets.json` (the `$comment` and the `bundle` block: how budgets are set, "the size measured on CI when it was set plus about 10%"; it says "WASM sizes (Phase 1b) are added here when they are checked").
- `.github/workflows/website.yml` lines 100 to 125 (how the site, app included, is uploaded to GitHub Pages).
- `rust-toolchain.toml`.

## Known facts

- (2026-12-12, adviser) The live site `https://shibbir.me/dbtablesketch/` answers through Cloudflare (`server: cloudflare`, a `cf-ray` header) in front of GitHub Pages (`shibbirweb.github.io/dbtablesketch/` redirects there). No `.wasm` is deployed yet, so compression of `.wasm` cannot be read from our own site; this part must not deploy anything.
- (2026-12-12, adviser) Parts 1 and 2: without `wasm-opt` the compressed files are smaller (import: 530,317 gzip against 562,156; core step 3: 123,148 against 137,721) but raw files larger (1,721,409 against 1,587,113) and about 4% slower; `recursive-protection` costs 2.5 KB and protects nothing in WebAssembly; a long operator chain (about 5,000 to 7,000 terms) ends in `RangeError` in every WebAssembly build. Estimates: `core.wasm` 230 to 690 KB gzip, `import.wasm` 530 to 562 KB gzip, both together 38% to 64% of 2 MB.
- (2026-12-12, adviser) The project never raises or lowers an existing budget; new budgets are set from a CI measurement plus about 10%. The real modules do not exist yet, so this part proposes the shape of the budget (keys, what is measured, the 2 MB ceiling) and starting numbers marked as to be set from CI when CR-04 builds them; it does not edit `performance-budgets.json`.

## Code

Files: `spikes/wasm-bundle-size/check-wasm-serving.ts` (new), `results/wasm-serving.md`, this plan's `findings.md`. Nothing else changes; no cargo build is needed unless step 2 needs one more measurement.

1. Serving, from saved responses only (save each to `~/prefetch/dbtablesketch/wasm-bundle-size/serving/`): `check-wasm-serving.ts` requests a few public `.wasm` files with `Accept-Encoding: gzip, br` and records status, `content-type`, `content-encoding`, `content-length` and the bytes received:
   - two or three `.wasm` files served by GitHub Pages directly (`*.github.io`); find them with `gh search code --extension wasm` or a known project's Pages site, and say which;
   - two or three `.wasm` files behind Cloudflare (a `server: cloudflare` answer);
   - one plain `.js` file from `https://shibbir.me/dbtablesketch/app/` as the reference for what our site compresses today.
   Use a plain `User-Agent: wasm-serving-check`. From these, say whether GitHub Pages and Cloudflare compress `application/wasm`, with which encoding, and whether the content type is right for `instantiateStreaming`. Read Cloudflare's and GitHub's documentation on compressed content types with `curl` and quote the line that decides it, marked (verify) if the answer only comes from documentation. Write `results/wasm-serving.md`.
2. Build choice: with the serving answer, choose between build B (`wasm-opt -Oz`) and build E (no `wasm-opt`) for both modules, or `wasm-opt` with other flags if a quick try on the stand-ins (one or two runs, for example `-Oz --converge` or `-O2`) shows a smaller compressed file; record any such try in `results/`. Name the cargo profile exactly as it would go in the root `Cargo.toml` (`[profile.wasm-release]` inheriting `release`, or the release profile itself) and the sqlparser features (`std` only, D3 and part 1).
3. Split boundary: from the numbers, judge keep (core at startup, import prefetched after load), merge into one module, or load `import.wasm` only on the first import. Weigh startup bytes, the serde_json copy both modules carry (part 2), the prefetch's effect on a slow connection, and that DBML and the Rails importer will join `import.wasm` later (D11). Give the startup bytes for each option from the measured and estimated sizes.
4. Tools to pin: `wasm-bindgen` crate and CLI at the same exact version and how CI installs the CLI (a cached `cargo install --locked`, or a release binary download; say which is simpler on GitHub Actions); binaryen if `wasm-opt` stays (npm `binaryen` on Bun, a version pinned in `package.json`); the `wasm32-unknown-unknown` target in `rust-toolchain.toml` (`targets = [...]`).
5. `findings.md`, five sections, under about 80 lines together:
   - `## Serving (part 3)`: the table from `results/wasm-serving.md` and the answer.
   - `## Build (part 3)`: the chosen profile, sqlparser features, `wasm-opt` or not, the tools to pin.
   - `## Split (part 3)`: the options with startup bytes and the choice.
   - `## Budgets (part 3)`: proposed keys for a `wasm` block in `performance-budgets.json` (for example `coreGzipBytes`, `importGzipBytes`, `totalGzipBytes` with the 2 MB ceiling), how CI measures them (the same gzip 9 as `scripts/bundle-size.ts`), and that the numbers are set from CI when CR-04 first builds the real modules.
   - `## Recommendation (part 3)`: what D10 and D11 should say, as exact replacement lines for D10's "Keep WASM small" bullet and "Verify whether Pages compresses", and for D11's split bullet and its "WASM bundle under about 2 MB compressed" target with the measured numbers; plus what CR-04 must build in: a guard for the `RangeError` (catch it, fail the statement, start a fresh module instance) and the round-trip and export checks part 2 ran as conformance tests.

## Steps

1. `git pull` on `spike/wasm-bundle-size`.
2. Follow the Code section.
3. Commit (`chore:[#307] ...` for the spike, `docs:[#307] ...` for `findings.md` and this plan), push.
4. Tick this part in Status, rewrite Handoff ("CI not checked", per the CI row; Left: the adviser takes the findings into D10, D11 and PROGRESS on a `docs/*` branch), commit and push.

## Done when

- When `findings.md` has the Split, Build, Serving, Budgets and Recommendation sections, each number in them is copied from a spike run or a saved response, and `cargo clean` has run if cargo ran.

## Review before ending

- `git diff origin/develop --stat` lists only `spikes/wasm-bundle-size/` (no `target/`, no `pkg/`, no `.wasm`) and this plan folder.
- `cargo clean` ran after the last cargo command, if any.

- Tick this part in README Status and rewrite README Handoff.
