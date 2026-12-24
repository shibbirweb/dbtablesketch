//! The registry of instance settings (decision D2): each setting's key, its default and the check
//! a new value must pass, in the order the API lists them. A new setting is one more entry here,
//! never another `match` arm, and needs no migration.

use std::borrow::Cow;

use serde_json::{Map, Value};

use crate::error::FieldError;

/// Whether visitors may create an account on the sign-up page (SV-05.5, SV-05.6).
pub const SIGN_UP_OPEN_KEY: &str = "sign_up_open";

/// Whether everyone who can reach the server may draw at `/draw` without an account (PG-01.5).
pub const PLAYGROUND_OPEN_KEY: &str = "playground_open";

/// The most tables a playground diagram may have, or null for no cap (PG-02.1).
pub const PLAYGROUND_TABLE_CAP_KEY: &str = "playground_table_cap";

/// The highest cap an admin may set (PG-02.1).
const HIGHEST_PLAYGROUND_TABLE_CAP: u32 = 10_000;

/// Whether snapshots past their date expire (PG-05.1).
pub const SNAPSHOT_EXPIRY_KEY: &str = "snapshot_expiry";

/// How the server checks for a newer release (SV-08.1): `off`, `manual` or `daily`.
pub const UPDATE_CHECK_KEY: &str = "update_check";

/// The code a key that names no instance setting answers with (SV-05.3).
pub const UNKNOWN_SETTING_CODE: &str = "unknown_setting";

/// One instance setting: its key in the API and the database, its value on a new instance, and the
/// check a value must pass before it is saved.
pub struct SettingDefinition {
    /// The key, `sign_up_open` for example.
    pub key: &'static str,
    /// The value a new instance answers with, and the one read when no row is stored.
    pub default_value: fn() -> Value,
    /// Checks a new value; the field error names this key.
    pub check: fn(&Value) -> Result<(), FieldError>,
}

/// Every instance setting, in the order `GET /api/instance/settings` lists them.
pub const INSTANCE_SETTINGS: &[SettingDefinition] = &[
    SettingDefinition {
        key: SIGN_UP_OPEN_KEY,
        default_value: sign_up_open_default,
        check: check_sign_up_open,
    },
    SettingDefinition {
        key: PLAYGROUND_OPEN_KEY,
        default_value: playground_open_default,
        check: check_playground_open,
    },
    SettingDefinition {
        key: PLAYGROUND_TABLE_CAP_KEY,
        default_value: playground_table_cap_default,
        check: check_playground_table_cap,
    },
    SettingDefinition {
        key: SNAPSHOT_EXPIRY_KEY,
        default_value: snapshot_expiry_default,
        check: check_snapshot_expiry,
    },
    SettingDefinition {
        key: UPDATE_CHECK_KEY,
        default_value: update_check_default,
        check: check_update_check,
    },
];

/// The definition of the setting with this key, `None` for a key no setting has.
pub fn setting_definition(key: &str) -> Option<&'static SettingDefinition> {
    INSTANCE_SETTINGS
        .iter()
        .find(|definition| definition.key == key)
}

/// The field error for a key no instance setting has (SV-05.3).
pub fn unknown_setting_error(key: &str) -> FieldError {
    FieldError {
        field: Cow::Owned(key.to_owned()),
        code: UNKNOWN_SETTING_CODE,
        message: "This instance has no setting with this name.",
    }
}

/// How the server checks for a newer release (SV-08.1).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum UpdateCheckMode {
    /// The server never asks for the newest release (the default).
    Off,
    /// The server asks only when the admin presses the button.
    Manual,
    /// The server asks once a day.
    Daily,
}

impl UpdateCheckMode {
    /// Every mode, in the order the settings page lists them.
    pub const ALL: [Self; 3] = [Self::Off, Self::Manual, Self::Daily];

    /// The mode's name in the API and the database.
    pub fn name(self) -> &'static str {
        match self {
            Self::Off => "off",
            Self::Manual => "manual",
            Self::Daily => "daily",
        }
    }

    /// The mode with this name, `None` for a name no mode has.
    pub fn from_name(name: &str) -> Option<Self> {
        Self::ALL.into_iter().find(|mode| mode.name() == name)
    }
}

/// The instance settings as other features read them, each one its stored value or its default.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct InstanceSettings {
    /// Whether visitors may create an account (SV-05.6).
    pub sign_up_open: bool,
    /// Whether `/draw` is open to everyone (PG-01.5).
    pub playground_open: bool,
    /// The most tables a playground diagram may have, `None` for no cap (PG-02.1).
    pub playground_table_cap: Option<u32>,
    /// Whether snapshots past their date expire (PG-05).
    pub snapshot_expiry: bool,
    /// How the server checks for a newer release (SV-08).
    pub update_check: UpdateCheckMode,
}

impl InstanceSettings {
    /// The settings from every key's value, as [`setting_values`] answers them.
    pub fn from_values(values: &Map<String, Value>) -> Self {
        Self {
            sign_up_open: values
                .get(SIGN_UP_OPEN_KEY)
                .and_then(Value::as_bool)
                .unwrap_or(false),
            playground_open: values
                .get(PLAYGROUND_OPEN_KEY)
                .and_then(Value::as_bool)
                .unwrap_or(true),
            playground_table_cap: values.get(PLAYGROUND_TABLE_CAP_KEY).and_then(table_cap_of),
            snapshot_expiry: values
                .get(SNAPSHOT_EXPIRY_KEY)
                .and_then(Value::as_bool)
                .unwrap_or(false),
            update_check: values
                .get(UPDATE_CHECK_KEY)
                .and_then(Value::as_str)
                .and_then(UpdateCheckMode::from_name)
                .unwrap_or(UpdateCheckMode::Off),
        }
    }
}

/// Every instance setting with its value, from the stored rows (key and value as JSON text): a
/// key with no row, or a stored value that no longer passes its check, reads its default; a
/// stored key no setting has (left by a newer version) is left out.
pub fn setting_values(stored_rows: &[(String, String)]) -> Map<String, Value> {
    INSTANCE_SETTINGS
        .iter()
        .map(|definition| {
            let stored_value = stored_rows
                .iter()
                .find(|(key, _)| key == definition.key)
                .and_then(|(_, value_text)| serde_json::from_str::<Value>(value_text).ok())
                .filter(|value| (definition.check)(value).is_ok());
            let value = stored_value.unwrap_or_else(definition.default_value);
            (definition.key.to_owned(), value)
        })
        .collect()
}

fn sign_up_open_default() -> Value {
    Value::Bool(false)
}

fn check_sign_up_open(value: &Value) -> Result<(), FieldError> {
    check_boolean(SIGN_UP_OPEN_KEY, value)
}

fn playground_open_default() -> Value {
    Value::Bool(true)
}

fn check_playground_open(value: &Value) -> Result<(), FieldError> {
    check_boolean(PLAYGROUND_OPEN_KEY, value)
}

fn playground_table_cap_default() -> Value {
    Value::Null
}

fn check_playground_table_cap(value: &Value) -> Result<(), FieldError> {
    if value.is_null() || table_cap_of(value).is_some() {
        return Ok(());
    }
    Err(FieldError {
        field: Cow::Borrowed(PLAYGROUND_TABLE_CAP_KEY),
        code: "playground_table_cap_invalid",
        message: "Give a whole number from 1 to 10000, or nothing for no limit.",
    })
}

/// The cap a value gives, `None` when it is not a whole number from 1 to 10000.
fn table_cap_of(value: &Value) -> Option<u32> {
    value
        .as_u64()
        .and_then(|table_count| u32::try_from(table_count).ok())
        .filter(|table_count| (1..=HIGHEST_PLAYGROUND_TABLE_CAP).contains(table_count))
}

fn snapshot_expiry_default() -> Value {
    Value::Bool(false)
}

fn check_snapshot_expiry(value: &Value) -> Result<(), FieldError> {
    check_boolean(SNAPSHOT_EXPIRY_KEY, value)
}

fn check_boolean(key: &'static str, value: &Value) -> Result<(), FieldError> {
    if value.is_boolean() {
        return Ok(());
    }
    Err(FieldError {
        field: Cow::Borrowed(key),
        code: "setting_boolean_required",
        message: "Give true or false.",
    })
}

fn update_check_default() -> Value {
    Value::String(UpdateCheckMode::Off.name().to_owned())
}

fn check_update_check(value: &Value) -> Result<(), FieldError> {
    if value
        .as_str()
        .and_then(UpdateCheckMode::from_name)
        .is_some()
    {
        return Ok(());
    }
    Err(FieldError {
        field: Cow::Borrowed(UPDATE_CHECK_KEY),
        code: "update_check_invalid",
        message: "Choose off, manual or daily.",
    })
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn a_new_instance_reads_every_default() {
        let values = setting_values(&[]);
        assert_eq!(
            Value::Object(values.clone()),
            json!({
                "sign_up_open": false,
                "playground_open": true,
                "playground_table_cap": null,
                "snapshot_expiry": false,
                "update_check": "off",
            })
        );
        assert_eq!(
            InstanceSettings::from_values(&values),
            InstanceSettings {
                sign_up_open: false,
                playground_open: true,
                playground_table_cap: None,
                snapshot_expiry: false,
                update_check: UpdateCheckMode::Off,
            }
        );
    }

    #[test]
    fn stored_values_are_read_and_bad_or_unknown_ones_are_left_out() {
        let stored_rows = vec![
            ("sign_up_open".to_owned(), "true".to_owned()),
            ("update_check".to_owned(), "\"hourly\"".to_owned()),
            ("playground_table_cap".to_owned(), "0".to_owned()),
            ("retired_setting".to_owned(), "1".to_owned()),
        ];
        let values = setting_values(&stored_rows);
        assert_eq!(
            Value::Object(values),
            json!({
                "sign_up_open": true,
                "playground_open": true,
                "playground_table_cap": null,
                "snapshot_expiry": false,
                "update_check": "off",
            })
        );
    }

    #[test]
    fn every_mode_name_reads_back() {
        for mode in UpdateCheckMode::ALL {
            assert_eq!(UpdateCheckMode::from_name(mode.name()), Some(mode));
        }
        assert_eq!(UpdateCheckMode::from_name("hourly"), None);
    }
}
