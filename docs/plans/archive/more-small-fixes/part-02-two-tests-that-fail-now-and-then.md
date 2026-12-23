# Part 2: Two tests that fail now and then

## Goal

The server's binary tests no longer lose their port to another program, and WS-02.3 no longer depends on when the page is ready.

## Read first

1. This plan's README and part 1's Handoff.
2. The files the Code section names.

## Known facts

- `free_port()` in `crates/dbtablesketch-server/tests/binary.rs` binds port 0, closes the listener and hands the number on; another test of the same run can take it before the binary does. The binary accepts only ports 1 to 65535 (SV-01.6), which stays.
- When it cannot listen, the binary ends with `cannot listen on <address>` on stderr, which the tests inherit; `RunningServer::start` then panics that stdout closed.
- WS-02.3 (`website/tests/e2e/landing-page.spec.ts`) clicks each number, expects the address to end with the list's id and the list's heading in the viewport. It failed once in CI (#901) with the address right and the page not scrolled. `global.css` scrolls smoothly when motion is allowed; the page is a static export that hydrates after it loads.

## Code

Files: `crates/dbtablesketch-server/tests/binary.rs`, `website/tests/e2e/landing-page.spec.ts`; the website's component or style only if the fault is the page's; this README.

1. **The port:** starting a server for a test takes a function that builds the command for a port, not a finished command; when the binary ends before its startup line and its stderr says `cannot listen on`, it is started again on another free port, at most five times. Any other early end fails at once with the stderr in the message. Tests that restart on the same port, or check the port itself, take the port from the running server. No sleep, and no change to the server.
2. **WS-02.3:** read the failure's log and trace if GitHub still has them (`gh run list`, #901), then the page: does a click before hydration, a layout shift from the lists' animations, or a second click during a smooth scroll stop it? Write the cause in Handoff with what shows it. If a visitor could meet it, fix the page and add a test for that; if only the test can, make the test wait for the thing it needs (the scroll's end, not a time). If the cause cannot be shown, say so plainly and make the smallest change that rules out the likely one.
3. No CHANGELOG line unless the page changed.

## Steps

1. `git pull` on `fix/more-small-fixes`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- The binary tests pass ten times in a row locally (`cargo test -p dbtablesketch-server --test binary`, before `cargo clean`).
- Handoff names the cause of WS-02.3 or says it was not found.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters; only the fixtures this part names changed.
- Tick this part in README Status and rewrite README Handoff.
