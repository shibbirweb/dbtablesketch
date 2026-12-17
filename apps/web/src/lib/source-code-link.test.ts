import { describe, expect, test } from "vitest";

import { sourceCodeLinkFor } from "./source-code-link.ts";

// The same cases as the server's tests in `crates/dbtablesketch-server/src/features/update_check/build.rs`.
describe("sourceCodeLinkFor", () => {
  const buildCommit = "0123456789abcdef0123456789abcdef01234567";

  test("SV-09.1 a stable release build links its release tag", () => {
    expect(
      sourceCodeLinkFor({
        version: "1.2.0",
        channel: "stable",
        commit: buildCommit,
        releaseTag: "v1.2.0",
      }),
    ).toBe("https://github.com/shibbirweb/dbtablesketch/tree/v1.2.0");
  });

  test("SV-09.1 a beta release build links its release tag", () => {
    expect(
      sourceCodeLinkFor({
        version: "0.2.0-beta.1",
        channel: "beta",
        commit: buildCommit,
        releaseTag: "v0.2.0-beta.1",
      }),
    ).toBe("https://github.com/shibbirweb/dbtablesketch/tree/v0.2.0-beta.1");
  });

  test("SV-09.1 a development build links its commit", () => {
    expect(
      sourceCodeLinkFor({ version: "0.2.0", channel: "dev", commit: buildCommit, releaseTag: "" }),
    ).toBe(`https://github.com/shibbirweb/dbtablesketch/tree/${buildCommit}`);
  });

  test("SV-09.1 a beta build without its release tag links its commit", () => {
    expect(
      sourceCodeLinkFor({ version: "0.2.0", channel: "beta", commit: buildCommit, releaseTag: "" }),
    ).toBe(`https://github.com/shibbirweb/dbtablesketch/tree/${buildCommit}`);
  });

  test("SV-09.1 a release tag for another version links the commit", () => {
    expect(
      sourceCodeLinkFor({
        version: "1.2.0",
        channel: "stable",
        commit: buildCommit,
        releaseTag: "v1.1.0",
      }),
    ).toBe(`https://github.com/shibbirweb/dbtablesketch/tree/${buildCommit}`);
  });

  test("SV-09.1 a build without a known commit links the repository", () => {
    expect(
      sourceCodeLinkFor({ version: "0.2.0", channel: "dev", commit: "", releaseTag: "" }),
    ).toBe("https://github.com/shibbirweb/dbtablesketch");
    expect(
      sourceCodeLinkFor({ version: "0.2.0", channel: "dev", commit: "unknown", releaseTag: "" }),
    ).toBe("https://github.com/shibbirweb/dbtablesketch");
    expect(
      sourceCodeLinkFor({
        version: "0.2.0",
        channel: "dev",
        commit: "0123456789ABCDEF0123456789ABCDEF01234567",
        releaseTag: "",
      }),
    ).toBe("https://github.com/shibbirweb/dbtablesketch");
  });
});
