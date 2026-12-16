// The `wasm-bindgen` CLI that writes the WebAssembly modules' JavaScript glue (CR-04.1). It must
// be the exact version `crates/dbtablesketch-wasm` pins, and it is installed from the project's
// GitHub release archive only when the archive's sha256 equals the one committed here (never the
// release's own `.sha256sum` file alone). `install-wasm-bindgen.ts` downloads it,
// `scripts/build-wasm.ts` checks the version before it builds.
//
// To move to a new version: change the pin in `crates/dbtablesketch-wasm/Cargo.toml`, then
// `wasmBindgenVersion` and both sha256 values below, read from the release's `.sha256sum` assets
// and checked against a download (`shasum -a 256 <archive>`).

/** The CLI version, equal to the crate's `wasm-bindgen = "=x.y.z"` pin. */
export const wasmBindgenVersion = "0.2.130";

/** A release archive for one platform and its committed sha256. */
export type WasmBindgenArchive = {
  platform: NodeJS.Platform;
  architecture: string;
  /** The Rust target in the archive's name. */
  target: string;
  sha256: string;
};

/**
 * The archives the project installs: Linux on x64 for CI, Linux on arm64 for the arm64 Docker
 * image (SV-02.7) and Docker builds on Apple silicon, macOS on Apple silicon for local builds.
 */
export const wasmBindgenArchives: WasmBindgenArchive[] = [
  {
    platform: "linux",
    architecture: "x64",
    target: "x86_64-unknown-linux-musl",
    sha256: "9687f3bb551b9f66f37ed32a40d7913a00f7962db653054e56857bc306c3227f",
  },
  {
    platform: "linux",
    architecture: "arm64",
    target: "aarch64-unknown-linux-musl",
    sha256: "99ffc93ce80081b91632e2b539b782821a8f3439ab0fddc645287462b2f55d3d",
  },
  {
    platform: "darwin",
    architecture: "arm64",
    target: "aarch64-apple-darwin",
    sha256: "b90ddb9357f584b1af897d58ad77e4cce2b48fc17e2a967bc249a87f72809444",
  },
];

/** The archive for a platform and architecture (`process.platform`, `process.arch`), if any. */
export function archiveFor(
  platform: NodeJS.Platform,
  architecture: string,
): WasmBindgenArchive | undefined {
  return wasmBindgenArchives.find(
    (archive) => archive.platform === platform && archive.architecture === architecture,
  );
}

/** The archive's file name, which is also the folder it unpacks to without `.tar.gz`. */
export function archiveFileName(archive: WasmBindgenArchive): string {
  return `wasm-bindgen-${wasmBindgenVersion}-${archive.target}.tar.gz`;
}

/** The archive's download address on the project's GitHub releases. */
export function archiveUrl(archive: WasmBindgenArchive): string {
  return `https://github.com/wasm-bindgen/wasm-bindgen/releases/download/${wasmBindgenVersion}/${archiveFileName(archive)}`;
}

/** Why a download's sha256 is not the committed one, or `null` when they are equal. */
export function checksumProblem(expectedSha256: string, actualSha256: string): string | null {
  if (actualSha256.trim().toLowerCase() === expectedSha256.toLowerCase()) {
    return null;
  }
  return `sha256 ${actualSha256.trim()} is not the committed ${expectedSha256}`;
}

/** The version in `wasm-bindgen --version` output (`wasm-bindgen 0.2.130`), or `null`. */
export function versionInOutput(versionOutput: string): string | null {
  return /^wasm-bindgen (\d+\.\d+\.\d+)\b/m.exec(versionOutput.trim())?.[1] ?? null;
}

/** Why the installed CLI cannot build the modules, or `null` when its version is the pinned one. */
export function versionProblem(versionOutput: string, pinnedVersion: string): string | null {
  const installedVersion = versionInOutput(versionOutput);
  if (installedVersion === pinnedVersion) {
    return null;
  }
  return `wasm-bindgen ${installedVersion ?? "(unknown version)"} is installed, but the crate pins ${pinnedVersion}; install it with bun scripts/ci/install-wasm-bindgen.ts`;
}

/** The exact version a `Cargo.toml` pins `wasm-bindgen` to (`"=x.y.z"`), or `null`. */
export function pinnedVersionIn(manifestText: string): string | null {
  const manifest = Bun.TOML.parse(manifestText) as {
    dependencies?: Record<string, string | { version?: string }>;
  };
  const declaration = manifest.dependencies?.["wasm-bindgen"];
  const requirement = typeof declaration === "string" ? declaration : declaration?.version;
  return /^=(\d+\.\d+\.\d+)$/.exec(requirement ?? "")?.[1] ?? null;
}
