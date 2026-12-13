// Installs the pinned `wasm-bindgen` CLI (CR-04.1): downloads the release archive for this
// platform, refuses it unless its sha256 equals the committed one (`wasm-bindgen-version.ts`),
// and only then unpacks it. Prints the folder holding the `wasm-bindgen` binary, and on GitHub
// Actions adds it to `PATH` for the next steps.
//
//     bun scripts/ci/install-wasm-bindgen.ts <folder>
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

import {
  archiveFileName,
  archiveFor,
  archiveUrl,
  checksumProblem,
  wasmBindgenVersion,
} from "./wasm-bindgen-version";

if (import.meta.main) {
  const folderArgument = process.argv[2];
  if (!folderArgument) {
    console.error("Usage: bun scripts/ci/install-wasm-bindgen.ts <folder>");
    process.exit(1);
  }
  const archive = archiveFor(process.platform, process.arch);
  if (!archive) {
    console.error(
      `No wasm-bindgen ${wasmBindgenVersion} archive is committed for ${process.platform} ${process.arch}; add one to scripts/ci/wasm-bindgen-version.ts`,
    );
    process.exit(1);
  }
  const response = await fetch(archiveUrl(archive));
  if (!response.ok) {
    console.error(`Downloading ${archiveUrl(archive)} failed: ${response.status}`);
    process.exit(1);
  }
  const archiveBytes = new Uint8Array(await response.arrayBuffer());
  const actualSha256 = new Bun.CryptoHasher("sha256").update(archiveBytes).digest("hex");
  const problem = checksumProblem(archive.sha256, actualSha256);
  if (problem) {
    console.error(`${archiveFileName(archive)}: ${problem}; not installing it.`);
    process.exit(1);
  }
  const folder = resolve(folderArgument);
  mkdirSync(folder, { recursive: true });
  const archivePath = join(folder, archiveFileName(archive));
  writeFileSync(archivePath, archiveBytes);
  const unpack = Bun.spawnSync(["tar", "-xzf", archivePath, "-C", folder], {
    stdout: "inherit",
    stderr: "inherit",
  });
  if (unpack.exitCode !== 0) {
    console.error(`Unpacking ${archivePath} failed.`);
    process.exit(1);
  }
  const binaryFolder = join(folder, archiveFileName(archive).replace(/\.tar\.gz$/, ""));
  if (process.env.GITHUB_PATH) {
    appendFileSync(process.env.GITHUB_PATH, `${binaryFolder}\n`);
  }
  console.log(`wasm-bindgen ${wasmBindgenVersion} (sha256 ${actualSha256}) in ${binaryFolder}`);
}
