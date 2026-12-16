import { expect, test } from "bun:test";

import {
  archiveFileName,
  archiveFor,
  archiveUrl,
  checksumProblem,
  pinnedVersionIn,
  versionInOutput,
  versionProblem,
} from "./wasm-bindgen-version";

const linuxSha256 = "9687f3bb551b9f66f37ed32a40d7913a00f7962db653054e56857bc306c3227f";

test("the Linux archive is found by platform and architecture, with its release address", () => {
  const archive = archiveFor("linux", "x64");
  expect(archive?.sha256).toBe(linuxSha256);
  expect(archiveFileName(archive!)).toBe("wasm-bindgen-0.2.130-x86_64-unknown-linux-musl.tar.gz");
  expect(archiveUrl(archive!)).toBe(
    "https://github.com/wasm-bindgen/wasm-bindgen/releases/download/0.2.130/wasm-bindgen-0.2.130-x86_64-unknown-linux-musl.tar.gz",
  );
  expect(archiveFor("linux", "arm64")?.target).toBe("aarch64-unknown-linux-musl");
  expect(archiveFor("darwin", "arm64")?.target).toBe("aarch64-apple-darwin");
  expect(archiveFor("win32", "x64")).toBeUndefined();
});

test("a download is accepted only when its sha256 equals the committed one", () => {
  expect(checksumProblem(linuxSha256, linuxSha256)).toBeNull();
  expect(checksumProblem(linuxSha256, `${linuxSha256.toUpperCase()}\n`)).toBeNull();
  expect(checksumProblem(linuxSha256, "0".repeat(64))).toBe(
    `sha256 ${"0".repeat(64)} is not the committed ${linuxSha256}`,
  );
});

test("the installed CLI must report the crate's pinned version", () => {
  expect(versionInOutput("wasm-bindgen 0.2.130\n")).toBe("0.2.130");
  expect(versionProblem("wasm-bindgen 0.2.130\n", "0.2.130")).toBeNull();
  expect(versionProblem("wasm-bindgen 0.2.129\n", "0.2.130")).toContain(
    "wasm-bindgen 0.2.129 is installed, but the crate pins 0.2.130",
  );
  expect(versionProblem("something else", "0.2.130")).toContain("(unknown version)");
});

test("the crate's pin is read only when it is exact", () => {
  expect(pinnedVersionIn('[dependencies]\nwasm-bindgen = "=0.2.130"\n')).toBe("0.2.130");
  expect(pinnedVersionIn('[dependencies]\nwasm-bindgen = { version = "=0.2.130" }\n')).toBe(
    "0.2.130",
  );
  expect(pinnedVersionIn('[dependencies]\nwasm-bindgen = "0.2"\n')).toBeNull();
  expect(pinnedVersionIn("[dependencies]\n")).toBeNull();
});
