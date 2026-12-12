# wasm-bundle-size spike (#307)

Measures what the Rust core costs as WebAssembly, to confirm or change the
`core.wasm` and `import.wasm` split and the size target of D11
(`docs/plans/04-decisions.md`). The plan and the findings are in
`docs/plans/tasks/wasm-bundle-size/`.

This folder lives on the `spike/wasm-bundle-size` branch only and is never
merged. Each package in it is a standalone Cargo package with its own empty
`[workspace]` table, so the repository's workspace, `cargo test` and CI never
build it. Built `.wasm` files are never committed; `results/` holds their
sizes.

## Packages

- `import-module/`: the `import.wasm` stand-in (part 1). Spike #306's
  statement splitter and extraction (copied from
  `origin/spike/sqlparser-coverage`) on sqlparser 0.64.0, behind one
  wasm-bindgen function, `import_sql(text, dialect_name)`, which returns a
  JSON summary. Its `native-timing` binary runs the same function natively.

## Tools

Installed into `~/prefetch/dbtablesketch/wasm-bundle-size/tools/`, never
globally:

```sh
rustup target add wasm32-unknown-unknown
cargo install --locked wasm-bindgen-cli --version 0.2.130 --root ~/prefetch/dbtablesketch/wasm-bundle-size/tools
cargo install --locked twiggy --version 0.8.0 --root ~/prefetch/dbtablesketch/wasm-bundle-size/tools
cd ~/prefetch/dbtablesketch/wasm-bundle-size/tools/binaryen   # a folder with a one-line package.json
bun add binaryen@132.0.0
```

`wasm-opt` runs on Bun as `bun node_modules/binaryen/bin/wasm-opt`
(`bunx --bun binaryen` starts `wasm-shell`, not `wasm-opt`).

## Run

From the repository root:

```sh
bun spikes/wasm-bundle-size/build-and-measure.ts   # builds A to E, sizes
bun spikes/wasm-bundle-size/time-import.ts         # speed against native, deep nesting
cd spikes/wasm-bundle-size/import-module && cargo clean
```

Both scripts rewrite `results/import-module.md` from what they saved in
`import-module/pkg/` (`build-sizes.json`, `import-timing.json`).
