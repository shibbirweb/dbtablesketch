//! The bodies of the instance settings endpoints.

use serde_json::{Map, Value};

/// The body of `PUT /api/instance/settings`: any of the setting keys with their new values.
pub type InstanceSettingsChanges = Map<String, Value>;

/// The answer of `GET` and `PUT /api/instance/settings`: every instance setting with its value.
pub type InstanceSettingsBody = Map<String, Value>;
