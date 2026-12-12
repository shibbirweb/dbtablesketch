import { expect, test } from "bun:test";
import { ioCratesIn } from "./core-has-no-io";

const cleanTree = [
  "dbtablesketch-core v0.0.0 (/repo/crates/dbtablesketch-core)",
  "serde v1.0.0",
  "serde_json v1.0.0",
  "itoa v1.0.0",
  "serde v1.0.0",
].join("\n");

test("CR-03.11 the core's dependency list with no I/O crate passes", () => {
  expect(ioCratesIn(cleanTree)).toEqual([]);
});

test("CR-03.11 a dependency on tokio or axum fails", () => {
  const tree = `${cleanTree}\ntokio v1.0.0\naxum v0.8.0\ntokio v1.0.0`;
  expect(ioCratesIn(tree)).toEqual(["axum", "tokio"]);
});

test("CR-03.11 crates are judged by exact name, not by a part of it", () => {
  expect(ioCratesIn("tokio-util-like v1.0.0\nmy-axum-helper v1.0.0\nserde_tower v1.0.0")).toEqual(
    [],
  );
});
