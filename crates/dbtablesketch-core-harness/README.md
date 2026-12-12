# dbtablesketch-core-harness

Runs the DBTableSketch core natively so the conformance suite in
`packages/core-protocol/conformance/` can drive it, the same suite the
TypeScript core passes (CR-03.3). It is a test tool, not shipped.

The binary reads one JSON request per line from standard input and writes
every message the core sends back (events, then the response) as one line to
standard output. File bytes travel as `{ "$bytes": "<base64>" }`. The core
itself does no I/O: this binary passes it the system time and random bytes.

## Run the conformance suite against it

From the repository root:

```
cargo build -p dbtablesketch-core-harness --profile conformance --locked
DBTABLESKETCH_CORE_HARNESS=target/conformance/dbtablesketch-core-harness \
  bun test crates/dbtablesketch-core-harness/tests/
cargo clean
```

CI runs the same two commands in the Ubuntu `rust` job, with
`DBTABLESKETCH_CORE_HARNESS` set to the same path.

The `conformance` profile (root `Cargo.toml`) is the dev profile with
`opt-level = 1`: debug assertions and overflow checks stay on, and the
checks that wait for an event (the import cancel check waits about half a
second for the first `progress` of a 4 MB input) see the core's own speed
rather than an unoptimized build's.

## passing-checks.txt

One conformance check name per line, sorted. The test fails when a listed
check does not pass, and when a check passes that is not listed (it prints
the names to add). The list only grows: a change that makes a listed check
fail has broken something.

A check runs only when the core reports every capability it needs in
`hello`, so the core reports exactly what it implements.
