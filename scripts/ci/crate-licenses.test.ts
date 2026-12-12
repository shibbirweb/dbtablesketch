import { expect, test } from "bun:test";
import { crateLicenseProblems } from "./crate-licenses";

const registry = "registry+https://github.com/rust-lang/crates.io-index";

test("an allowed crate passes", () => {
  const metadata = {
    packages: [{ name: "serde", version: "1.0.0", license: "MIT OR Apache-2.0", source: registry }],
  };
  expect(crateLicenseProblems(metadata)).toEqual([]);
});

test("an OR expression with one allowed part passes, and the old slash form too", () => {
  const metadata = {
    packages: [
      { name: "first", version: "1.0.0", license: "GPL-2.0-only OR MIT", source: registry },
      { name: "second", version: "1.0.0", license: "MIT/Apache-2.0", source: registry },
    ],
  };
  expect(crateLicenseProblems(metadata)).toEqual([]);
});

test("a license that is not allowed fails", () => {
  const metadata = {
    packages: [{ name: "closed", version: "2.0.0", license: "GPL-2.0-only", source: registry }],
  };
  expect(crateLicenseProblems(metadata)).toEqual([
    "closed@2.0.0: GPL-2.0-only is not on the allow list",
  ]);
});

test("a missing license fails, and the workspace's own crates are skipped", () => {
  const metadata = {
    packages: [
      { name: "unlicensed", version: "0.1.0", license: null, source: registry },
      { name: "dbtablesketch-core", version: "0.0.0", license: "AGPL-3.0-only", source: null },
    ],
  };
  expect(crateLicenseProblems(metadata)).toEqual([
    "unlicensed@0.1.0: no license is not on the allow list",
  ]);
});

test("a parenthesized OR inside an AND passes when every part has an allowed side", () => {
  const metadata = {
    packages: [
      {
        name: "unicode-ident",
        version: "1.0.0",
        license: "(MIT OR Apache-2.0) AND Unicode-3.0",
        source: registry,
      },
    ],
  };
  expect(crateLicenseProblems(metadata)).toEqual([]);
});
