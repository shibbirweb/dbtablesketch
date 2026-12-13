// @dbtablesketch/core-protocol: the messages between the UI and the core
// (docs/plans/09-core-interface.md). The Rust core is the source of truth: its types generate
// every protocol type with ts-rs into `./generated/`, which the files here re-export, and CI
// compares a fresh generation with the committed files (CR-03.13). Written here are only the
// request and event maps over the generated types, the envelope's messages, the names and
// runtime lists derived from them, and the palette.
export * from "./catalog";
export * from "./envelope";
export * from "./events";
export * from "./model";
export * from "./operations";
export * from "./palette";
export * from "./render";
export * from "./requests";
export type { Exact } from "./exact";
