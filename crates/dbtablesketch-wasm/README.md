# dbtablesketch-wasm

The DBTableSketch core as WebAssembly for the app's worker (CR-04,
decisions D10 and D11). One crate, built twice:

- `core`: without the `import` feature. The document and every request
  except the import parsers. The app loads it at startup.
- `import`: with the `import` feature, which carries the import parsers
  (`sqlparser` and the importers). It is fetched later, when idle or on an
  import.

Both expose the same entry points as `dbtablesketch_core::Core`, through
`wasm-bindgen`: `new WasmCore(appVersion)`, `handleMessage(messageJson,
bytes, byteLengths)`, `hasPendingWork()`, `runPendingWork()` and the static
`WasmCore.memoryBytes()`. Messages cross as JSON text. File bytes travel
beside the JSON: every `ArrayBuffer` in a message is replaced by
`{ "$bytes": <index> }`, `bytes` holds all the buffers one after another and
`byteLengths` the length of each. Answers come back as `OutgoingMessages`
(`messagesJson`, a JSON array, with `bytes` and `byteLengths` the same way).
The clock and random bytes come from `Date.now` and
`crypto.getRandomValues`, which a Web Worker and Bun both have.

## Build

From the repository root, with the `wasm-bindgen` CLI at the version the
crate pins (`wasm-bindgen = "=x.y.z"` in `Cargo.toml`):

```
bun scripts/ci/install-wasm-bindgen.ts ~/prefetch/dbtablesketch/wasm-bindgen
WASM_BINDGEN=~/prefetch/dbtablesketch/wasm-bindgen/wasm-bindgen-<version>-<target>/wasm-bindgen \
  bun scripts/build-wasm.ts
bun test crates/dbtablesketch-wasm/tests/
cargo clean
```

`install-wasm-bindgen.ts` downloads the release archive for Linux x64 or
macOS on Apple silicon and unpacks it only when its sha256 equals the one
committed in `scripts/ci/wasm-bindgen-version.ts`. `build-wasm.ts` refuses a
CLI of another version, builds each module with
`cargo build -p dbtablesketch-wasm --profile wasm-release --target wasm32-unknown-unknown --locked`
(`--features import` for `import`), runs `wasm-bindgen --target web` on it
and prints each module's size, gzip at level 9. No `wasm-opt`: the spike
(`docs/plans/archive/wasm-bundle-size/findings.md`) found it makes the
modules larger.

The files go to `target/wasm-modules/` (`--out <folder>` for another):
`core/core_bg.wasm` with its glue `core/core.js` and types `core/core.d.ts`,
and `import/import_bg.wasm` with `import/import.js` and `import/import.d.ts`.

CI runs the same steps in the Ubuntu `rust` job.

The `wasm-release` profile (root `Cargo.toml`) inherits `release` with
`opt-level = "z"`, `lto = true`, `codegen-units = 1`, `panic = "abort"` and
`strip = true`. `wasm-bindgen` warns that `strip` removes the
`target_features` section; it then uses its defaults, and the modules work
(the module test runs them).
