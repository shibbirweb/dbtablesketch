# dbtablesketch-wasm

The DBTableSketch core as WebAssembly for the app's worker (CR-04,
decisions D10 and D11). One crate, built four times:

- `core`: without a feature. The document and every request,
  the import sessions included; the app loads it at startup and its worker
  talks only to it. Exports `WasmCore`.
- `import`: with the `import` feature, which carries the import parsers
  (`sqlparser` and the importers). It runs in its own import worker, so a parse that never
  returns can be stopped by ending that worker, and is fetched later, when
  idle or on an import. It has the SQL formatter too, which needs `sqlparser`.
  Exports only `WasmImportParser` and `WasmSqlFormatter`.
- `dbml`: with the `dbml-import` feature, the DBML parser alone. It runs in
  the same import worker, beside `import`, and is fetched only when a DBML
  text is read. Exports only `WasmImportParser`.
- `export`: with the `export` feature, every export but our own file and
  DBML, which `core` writes: SQL, Markdown for AI, Laravel migrations,
  Laravel Blueprint and AdonisJS migrations. It runs in the same import worker and is fetched at
  idle after `import`, or on such an export. Exports only `WasmExportWriter`.

`WasmCore` has the same entry points as `dbtablesketch_core::Core`, through
`wasm-bindgen`: `new WasmCore(appVersion)`, `handleMessage(messageJson,
bytes, byteLengths)`, `hasPendingWork()`, `runPendingWork()` and the static
`WasmCore.memoryBytes()`. Messages cross as JSON text. File bytes travel
beside the JSON: every `ArrayBuffer` in a message is replaced by
`{ "$bytes": <index> }`, `bytes` holds all the buffers one after another and
`byteLengths` the length of each. Answers come back as `OutgoingMessages`
(`messagesJson`, a JSON array, with `bytes` and `byteLengths` the same way).
The clock and random bytes come from `Date.now` and
`crypto.getRandomValues`, which a Web Worker and Bun both have.

An import crosses two modules, `core` and the one that has the format's
parser:

1. `import.parse` (or `open` of SQL) in `core` checks the request, sends
   its first `progress` event and waits; `hasPendingWork()` stays false.
2. `takeImportParseRequests()` gives the parse to run, once, as a JSON array
   of `{ job_id, request_id, format, dialect, diagram_dialect }`. The parse
   reads the bytes of the request `request_id` names, which the worker
   still holds.
3. In the import worker, `new WasmImportParser(parseRequestJson, bytes)`,
   then `advance()` until it ends. Each call reads for about 20 ms and
   returns `{ "working": { done, total } }`, `{ "finished": <parsed
   import> }` or `{ "failed": <failure> }` as JSON text. Before the first
   call the worker gives it `watchStatements({ statementStarts(index),
   statementEnds() })`, which hears each statement the parse reads, so the
   worker knows which statement crashed the module (CR-04.7). A request may
   carry `failed_statements: [{ index, reason }]`: each named statement is
   reported as one that could not be read (`This statement could not be
   read (<reason>)`, and a skipped entry) without reading it.
4. Back in `core`, `deliverImportProgress(jobId, done, total)`,
   `deliverImportResult(jobId, parsedJson)` or
   `deliverImportFailure(jobId, failureJson)` hands each step over, and the
   next `runPendingWork()` calls send the same `progress` events and answer
   a parse in process sends. A step for a job that was cancelled or has
   answered is dropped (the call returns false).

An export of any other format than our own file and DBML crosses `core`
and `export`:

1. `export` of such a format in `core` checks the format, the options and
   the scope, sends one `progress` event and waits.
2. `takeExportRequest()` gives the export to write, once: `requestJson`
   (`{ job_id, request_id, format, scope, options, exported_at }`) and
   `documentBytes`, the open document as its file's JSON, compact.
3. In the import worker, `WasmExportWriter.write(requestJson,
   documentBytes)` writes it in one call and returns `filename`, `mime` and
   `bytes`, or `failureJson`.
4. Back in `core`, `deliverExportResult(jobId, filename, mime, bytes)` or
   `deliverExportFailure(jobId, failureJson)` hands it over, and the next
   `runPendingWork()` answers the request. An export for a job that was
   cancelled is dropped (the call returns false).

`sql.format` crosses `core` and `import` the same way: `core` checks it,
`takeSqlFormatRequest()` gives it once as JSON text (`{ job_id, request_id,
text, dialect, options }`), `WasmSqlFormatter.format(requestJson)` returns
`text` or `failureJson`, and `deliverSqlFormatResult(jobId, text)` or
`deliverSqlFormatFailure(jobId, failureJson)` hands it back.

The DBML text of code mode (`dbml.get`, `dbml.edit`) is read in `dbml`, and
laid out there for `dbml.format`:
`takeCodeReading()` gives a text once (`readingId`, `requestJson`, `text`,
and `schemaJson` when the reader needs the schema), `WasmCodeReader.read(
requestJson, text, schemaJson)` returns JSON text, and
`deliverCodeReading(readingId, answerJson)` or
`deliverCodeReadingFailure(readingId, failureJson)` hands it back. Ask for the
next text after every `handleMessage` and every `runPendingWork`. The reader
is one instance for the worker's life, since it keeps its last good reading.
While `isWaitingForCode()` a save or an export waits for that text; the worker
ends a wait that takes too long with `stopWaitingForCode()`.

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
(`--features import` for `import`, `dbml-import` for `dbml`, `export` for
`export`), with cargo's folder of downloaded crates left out of the paths in
panic messages (`--remap-path-prefix`), runs `wasm-bindgen --target web` on it
and prints each module's size, gzip at level 9. No `wasm-opt`: the spike
(`docs/plans/archive/wasm-bundle-size/findings.md`) found it makes the
modules larger.

The files go to `target/wasm-modules/` (`--out <folder>` for another):
`core/core_bg.wasm` with its glue `core/core.js` and types `core/core.d.ts`,
and `import`, `dbml` and `export` the same way in folders of their own.

CI runs the same steps in the Ubuntu `rust` job.

## In the app

The app imports the modules from `apps/web/src/lib/core/wasm-modules/`
(not committed), so build them there before the app is type-checked
(`bun run check`) or built:

```
cd apps/web
WASM_BINDGEN=<path to the CLI> bun run build:wasm
cd ../.. && cargo clean
```

A build without them stops with that instruction. In CI the `wasm` job
builds them once and the `js`, `e2e` and `performance` jobs download them
(the `wasm-modules` artifact); the website build builds them itself.

The app runs the Rust core: `startCoreWorker` starts `wasm-core-worker.ts`
(the TypeScript core stays in tests only, as the reference, and a CI check
reads the build's source maps to prove it is not in the app,
`scripts/ci/typescript-core-not-in-build.ts`). The page loads `core.wasm`
by `new URL(..., import.meta.url)` (which Vite turns into
`core_bg.<hash>.wasm` under `_app/immutable/assets/`), compiles it once with
`WebAssembly.compileStreaming` when the app prefetches its code after start
or when the first core worker starts, keeps the `WebAssembly.Module` and
posts it to every core worker (`{ kind: "core-module" }`, a message outside
the protocol, `core-module-loading.ts`), which instantiates it through the
glue's init. So neither worker fetches a `.wasm` file: both start from the
scripts the app keeps as Blob URLs for offline starts
(`core-worker-script.ts`, PG-10.2) once it has them.

`stats` answers `wasm_memory_bytes: 0` from the core itself, which cannot
read its memory; the worker's adapter (`wasm-core.ts`) fills it with
`WasmCore.memoryBytes()` plus the import worker's memory, which the import
worker sends with each parse step (CR-04.11).

`import.wasm` runs in an import worker of its own (`import-worker.ts`),
which the page starts next to each WebAssembly core worker and connects to
it with a `MessagePort` (`{ importWorkerPort }`, a message outside the
protocol). The page fetches the module once (`fetch` with
`priority: "low"`, compiled with `WebAssembly.compileStreaming`) when the
app is first idle (`prefetchImportModule`, called from `app-prefetch.ts`),
never before the first page has rendered; when the browser asks to save
data (`navigator.connection.saveData`) it fetches it only when an import
asks for it. The page keeps the compiled `WebAssembly.Module` and posts it
to every import worker, which instantiates it with the glue's `initSync`;
an import that arrives first asks the page for the module and waits for
the same load (`import-module-loading.ts`). The module is referenced only
from the page's bundle (`import_bg.<hash>.wasm` under `_app/immutable/assets/`):
the worker build drops every glue's default URL (`vite.config.ts`), so Vite
emits no second copy next to the workers.

`dbml.wasm` takes the same way without the idle fetch: the import worker
asks the page for it when the first parse with the format `dbml` arrives,
and a restarted worker gets the module the page kept.

`export.wasm` is fetched at idle too, once `import.wasm` has loaded
(`prefetchExportModule`), and under Save-Data only when the export dialog
opens (`prepareExportModule`). The import worker instantiates it at the first such export. A
load that fails is tried again by the next export, and a parse and an export
never wait for each other's module.

`wasm-core.ts` adapts `WasmCore` to the worker's messages (the bytes beside
the JSON, one job slice per event loop turn) and runs each parse through an
`ImportModuleHost` (`import-module-host.ts`): in the core worker
`importWorkerHost` sends the parse and its bytes (copied: it keeps
them to send the parse again) to the import worker, where
`serveImportModuleWork` runs it one slice per turn and sends back each step.
Such an export goes through the same host in one turn of its own.

The page replaces the import worker (`import-worker-restarts.ts`) when
a module crashes (a stack overflow or a trap) and when a running parse
starts no slice for 10 seconds (CR-04.8; tests set a shorter limit in
`importTimeLimitForTests` on the page's global object). The new worker gets
the kept compiled module, so no fetch, and the core worker gets its port
with the reason (`previousWorkerStop`): after a crash on a statement it
sends that parse again with the statement in `failed_statements` (up to 10
statements, then the import fails), and every other parse unchanged; after
a crash outside any statement, or the time limit, the parse fails with a
message. An export that crashed the module or ran past the limit fails with
a message; a parse beside it is sent again, and so is an export when a parse
stopped the worker.

The `wasm-release` profile (root `Cargo.toml`) inherits `release` with
`opt-level = "z"`, `lto = true`, `codegen-units = 1`, `panic = "abort"` and
`strip = true`; `scripts/build-wasm.ts` builds `dbml` with `opt-level = 2`,
since code mode waits for it. `wasm-bindgen` warns that `strip` removes the
`target_features` section; it then uses its defaults, and the modules work
(the module test runs them).
