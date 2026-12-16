//! The bodies of the instance settings endpoints.

use serde::Serialize;
use serde_json::{Map, Value};

/// The body of `PUT /api/instance/settings`: any of the setting keys with their new values.
pub type InstanceSettingsChanges = Map<String, Value>;

/// The answer of `GET` and `PUT /api/instance/settings`: every instance setting with its value.
pub type InstanceSettingsBody = Map<String, Value>;

/// The answer of `GET /api/instance/public` (SV-05.7, D3): only what the signed-out pages need,
/// never another setting.
#[derive(Debug, Serialize)]
pub struct PublicInstanceBody {
    /// Whether `/login` links to `/sign-up` and sign-up works (SV-05.6).
    pub sign_up_open: bool,
    /// Where the running version's source code is, for the footer of every server page
    /// (SV-09.3): `DBTABLESKETCH_SOURCE_URL` when it is set, else the build's own source.
    pub source_url: String,
}
