//! The app's files: the port the page handler reads them through, its rust-embed adapter over the
//! `apps/web` build, and the content type and cache header each file is served with (SV-01.3).

use std::borrow::Cow;
use std::marker::PhantomData;

use rust_embed::RustEmbed;

/// The page every path outside `/api/` and the app's files answers with (SV-01.2).
pub const INDEX_FILE: &str = "index.html";

/// The folder of content-hashed files, which never change under their name.
pub const IMMUTABLE_FOLDER: &str = "_app/immutable/";

/// One of the app's files, as its bytes.
pub struct AppFile {
    /// The file's content, borrowed from the binary when it is embedded.
    pub bytes: Cow<'static, [u8]>,
}

/// The port to the app's built files, looked up by their path relative to the build folder
/// (`index.html`, `_app/immutable/entry/start.abc123.js`), without a leading `/`.
pub trait AppAssets: Send + Sync {
    /// The file at `path`, or `None` when the build has no such file.
    fn file(&self, path: &str) -> Option<AppFile>;
}

/// The `apps/web` build, embedded in release builds and read from disk in debug builds. A server
/// built before the app compiles too and has no files (the page paths then answer 503).
#[derive(RustEmbed)]
#[folder = "../../apps/web/build"]
#[allow_missing = true]
pub struct AppBuild;

/// The adapter from a rust-embed folder to [`AppAssets`]: [`EmbeddedApp`] for the binary, a
/// fixture folder for the tests.
pub struct EmbeddedFolder<Folder: RustEmbed> {
    folder: PhantomData<fn() -> Folder>,
}

impl<Folder: RustEmbed> EmbeddedFolder<Folder> {
    /// The adapter over `Folder`.
    pub fn new() -> Self {
        Self {
            folder: PhantomData,
        }
    }
}

impl<Folder: RustEmbed> Default for EmbeddedFolder<Folder> {
    fn default() -> Self {
        Self::new()
    }
}

impl<Folder: RustEmbed> AppAssets for EmbeddedFolder<Folder> {
    fn file(&self, path: &str) -> Option<AppFile> {
        if !is_plain_relative_path(path) {
            return None;
        }
        Folder::get(path).map(|embedded_file| AppFile {
            bytes: embedded_file.data,
        })
    }
}

/// The app's build as the binary serves it.
pub type EmbeddedApp = EmbeddedFolder<AppBuild>;

/// Whether `path` names a file inside the build folder: no empty, `.` or `..` segment and no
/// backslash, so a debug build reading from disk never leaves the folder.
fn is_plain_relative_path(path: &str) -> bool {
    !path.contains('\\')
        && path
            .split('/')
            .all(|segment| !segment.is_empty() && segment != "." && segment != "..")
}

/// The content type a file is served with, from its extension (SV-01.3).
pub fn content_type_for(path: &str) -> &'static str {
    let extension = path
        .rsplit_once('.')
        .map(|(_, extension)| extension.to_ascii_lowercase())
        .unwrap_or_default();
    match extension.as_str() {
        "html" => "text/html; charset=utf-8",
        "js" => "text/javascript",
        "css" => "text/css",
        "wasm" => "application/wasm",
        "json" => "application/json",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "ico" => "image/x-icon",
        "woff2" => "font/woff2",
        "webmanifest" => "application/manifest+json",
        "txt" => "text/plain; charset=utf-8",
        _ => "application/octet-stream",
    }
}

/// The cache header a file is served with (SV-01.3): content-hashed files are kept for a year,
/// everything else (`index.html` above all) is checked with the server on every use.
pub fn cache_control_for(path: &str) -> &'static str {
    if path.starts_with(IMMUTABLE_FOLDER) {
        "public, max-age=31536000, immutable"
    } else {
        "no-cache"
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn content_types_come_from_the_extension() {
        assert_eq!(content_type_for("index.html"), "text/html; charset=utf-8");
        assert_eq!(content_type_for("_app/a.WASM"), "application/wasm");
        assert_eq!(content_type_for("robots"), "application/octet-stream");
    }

    #[test]
    fn paths_that_could_leave_the_build_folder_are_refused() {
        assert!(is_plain_relative_path("_app/immutable/entry/start.js"));
        assert!(!is_plain_relative_path("../Cargo.toml"));
        assert!(!is_plain_relative_path("_app/../../secret"));
        assert!(!is_plain_relative_path("_app\\..\\secret"));
        assert!(!is_plain_relative_path("/etc/passwd"));
        assert!(!is_plain_relative_path(""));
    }
}
