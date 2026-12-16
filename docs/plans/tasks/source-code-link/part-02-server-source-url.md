# Part 2: the server's source URL

## Goal

The server reads `DBTABLESKETCH_SOURCE_URL` like its other settings (an `http` or `https` URL, exit 2 on a bad value, SV-01.6) and `GET /api/instance/public` answers `source_url`: the setting when set, else part 1's computed link (D1) (SV-09.3 server half).

## Read first

1. This plan's README (Rules, Decisions, Handoff: what the previous part left).
2. `docs/plans/acceptance/07-platform.md`, SV-09.3 and SV-01.6.
3. `crates/dbtablesketch-server/src/config.rs` (`PUBLIC_URL_SETTING`, the setting list, the command line field, `parse_public_url`, the `Settings` struct and where `pick` reads each setting), `tests/settings.rs` (how a setting's sources, default and bad value are tested).
4. `src/features/instance/{handlers.rs, dto.rs, service.rs}` (`read_public_instance`, `PublicInstanceBody`), `src/state.rs` (`with_public_url`, `running_build`), `src/main.rs` (`run` builds the state), `tests/sign_up.rs` (the SV-05.7 test of the public answer).

## Known facts

1. `DBTABLESKETCH_PUBLIC_URL` (`PUBLIC_URL_SETTING` in `src/config.rs`) is the pattern to copy: a `SettingDefinition`, a field in `Settings`, a `with_*` on `AppState`.
2. Checked 2026-12-17: `GET /api/instance/public` answers `{ sign_up_open }` today and the SV-05.7 test in `tests/sign_up.rs` compares the whole body, so it gains `source_url`. `AppState` already holds `running_build` (update-check D8), which has `source_code_link()` since part 1.
3. A setting can come from the command line, the environment and the settings file, and a bad value stops the server with exit 2 (SV-01.6); `tests/settings.rs` and the binary tests cover that for every setting.

## Code

Files: `src/config.rs`, `src/state.rs`, `src/main.rs`, `src/features/instance/{handlers.rs, dto.rs}` (and `service.rs` only if the answer is built there), `tests/settings.rs`, `tests/sign_up.rs`, new tests where they fit (`tests/instance_settings.rs` or `tests/sign_up.rs`), this README.

1. `config.rs`: `SOURCE_URL_SETTING` (`key: "source_url"`, `variable: "DBTABLESKETCH_SOURCE_URL"`, default described as "not set, so the source link points at this build's own source"), in the setting list, a `--source-url <URL>` command line field ("Where a modified build's source code is (http:// or https://); every source link points there."), the settings file key, and `Settings::source_url: Option<String>` parsed with `parse_public_url` (same rule: `http://` or `https://` with a host; rename the parser to something both use, such as `parse_web_address`, if that reads better). Every place that lists settings (help text, the startup log if it lists them, a settings reference test) gains it.
2. `state.rs`: `source_url: Option<String>` with `with_source_url`, default `None`; `pub fn source_link(&self) -> String`: the setting when set, else `self.running_build.source_code_link()` (D1). `main.rs` `run` adds `.with_source_url(settings.source_url.clone())`.
3. `dto.rs`: `PublicInstanceBody` gains `source_url: String`; `read_public_instance` takes `State<AppState>` (or the piece it needs through `FromRef`) and answers `state.source_link()`. Update its doc comment: still only what signed-out pages need.
4. Tests:
   - `tests/settings.rs`: `// AC: SV-09.3` the setting read from the environment, the command line and the file (command line first, as the others), and a bad value (`ftp://x`, `example.com`) refused with the setting's message (the exit 2 path is the shared one SV-01.6 tests; add a binary test only if the other settings have one each).
   - `// AC: SV-09.3` `the_public_answer_gives_the_source_url_setting`: a state with `with_source_url(Some("https://git.example.com/fork"))` answers it as `source_url` to a signed-out request.
   - `// AC: SV-09.3` `without_the_setting_the_public_answer_gives_the_build_link`: a state with a test `RunningBuild` (a stable build with `release_tag: Some("v0.2.0")`, version 0.2.0) answers `https://github.com/shibbirweb/dbtablesketch/tree/v0.2.0`; one with only a commit answers `tree/<commit>`.
   - `tests/sign_up.rs` SV-05.7: the expected body gains `source_url` (the fixture build's link).

## Steps

1. `git pull` on `feat/source-code-link`.
2. Follow the Code section; fmt, clippy, `cargo test -p dbtablesketch-server --locked`, then `cargo clean`.
3. Commit with this README's Status and Handoff, push, wait for CI on the head commit and fix what this part broke.

## Done when

- When the SV-09.3 Rust tests (the setting's value answered as `source_url`, the computed link without it, a bad value refused with exit 2) pass in CI and every check on the head commit passes.

## Review before ending

- No secret or password in any message, log or output; no em-dash characters; `cargo clean` ran if Rust was built.
- Tick this part in README Status and rewrite README Handoff (what the next part builds on).
