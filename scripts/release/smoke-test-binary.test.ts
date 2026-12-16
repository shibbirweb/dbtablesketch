import { afterAll, describe, expect, test } from "bun:test";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { packArchive, releaseTargetNamed } from "./release-assets";
import {
  extractCommand,
  hashedScriptPath,
  smokeTestArchive,
  staticLinkProblem,
  versionOutputProblem,
} from "./smoke-test-binary";

const scratchFolder = mkdtempSync(join(tmpdir(), "smoke-test-binary-"));

afterAll(() => {
  rmSync(scratchFolder, { recursive: true, force: true });
});

describe("smoke test checks", () => {
  test("DR-05.3 --version must print exactly the tag's version", () => {
    expect(versionOutputProblem("dbtablesketch 0.2.0-beta.1\n", "0.2.0-beta.1")).toBeNull();
    expect(versionOutputProblem("dbtablesketch 0.2.0\n", "0.2.0-beta.1")).toBe(
      '`dbtablesketch --version` printed "dbtablesketch 0.2.0", not "dbtablesketch 0.2.0-beta.1".',
    );
    expect(versionOutputProblem("", "1.0.0")).toContain('printed ""');
  });

  test("DR-05.2 the hashed script path is read from the app's HTML", () => {
    const html = [
      "<!doctype html><html><head>",
      '<link href="/_app/immutable/assets/0.Ab12.css" rel="stylesheet">',
      '<link href="/_app/immutable/entry/start.Cd34.js" rel="modulepreload">',
      "</head><body><script>",
      'import("/_app/immutable/entry/app.Ef56.js")',
      "</script></body></html>",
    ].join("\n");
    expect(hashedScriptPath(html)).toBe("/_app/immutable/entry/start.Cd34.js");
    expect(hashedScriptPath('<script src="/app/_app/immutable/chunks/x.9z.js"></script>')).toBe(
      "/app/_app/immutable/chunks/x.9z.js",
    );
    expect(hashedScriptPath("<html><body>No scripts</body></html>")).toBeNull();
  });

  test("DR-05.2 the Linux binaries must be statically linked", () => {
    expect(
      staticLinkProblem(
        "ELF 64-bit LSB pie executable, x86-64, version 1 (SYSV), static-pie linked, stripped",
      ),
    ).toBeNull();
    expect(
      staticLinkProblem("ELF 64-bit LSB executable, ARM aarch64, statically linked, stripped"),
    ).toBeNull();
    expect(
      staticLinkProblem(
        "ELF 64-bit LSB pie executable, x86-64, dynamically linked, interpreter /lib64/ld-linux-x86-64.so.2",
      ),
    ).toContain("is not statically linked");
  });

  test("DR-05.2 the archive is unpacked with tar, and the zip with Windows' own bsdtar", () => {
    expect(extractCommand({ archivePath: "a.tar.gz", folder: "out", platform: "linux" })).toEqual({
      command: "tar",
      args: ["-xzf", "a.tar.gz", "-C", "out"],
    });
    const zip = extractCommand({ archivePath: "a.zip", folder: "out", platform: "win32" });
    expect(zip.command).toEndWith(join("System32", "tar.exe"));
    expect(zip.args).toEqual(["-xf", "a.zip", "-C", "out"]);
  });

  test.skipIf(process.platform === "win32")(
    "DR-05.3 the smoke test fails naming what a binary of another version printed",
    async () => {
      const binaryPath = join(scratchFolder, "fake-dbtablesketch");
      writeFileSync(binaryPath, '#!/bin/sh\necho "dbtablesketch 9.9.9"\n');
      chmodSync(binaryPath, 0o755);
      const outFolder = join(scratchFolder, "archives");
      mkdirSync(outFolder, { recursive: true });
      const archivePath = packArchive({
        releaseTarget: releaseTargetNamed("x86_64-unknown-linux-musl"),
        binaryPath,
        outFolder,
        version: "1.2.3",
      });
      await expect(
        smokeTestArchive({ archivePath, version: "1.2.3", shouldCheckStatic: false }),
      ).rejects.toThrow('printed "dbtablesketch 9.9.9", not "dbtablesketch 1.2.3"');
    },
  );
});
