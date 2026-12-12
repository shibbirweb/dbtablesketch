//! File bytes in a message. The protocol sends them as `ArrayBuffer`s (`bytes`, `base`, `other`),
//! which JSON cannot hold, so inside the core's JSON messages they are one marker object,
//! `{ "$bytes": [72, 105] }`, a list of byte values. The caller turns that into what its transport
//! carries: the native harness writes base64 on the pipe (`{ "$bytes": "SGk=" }`), and the WASM
//! build (CR-04) can hand the bytes over as they are. The core itself never encodes base64.

use serde::{Deserialize, Deserializer, de};
use serde_json::{Value, json};

/// The key of the marker object.
pub const BYTES_MARKER: &str = "$bytes";

/// Bytes read from or written to a message.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Bytes(pub Vec<u8>);

impl Bytes {
    /// The bytes in a marker object, or `None` when the value is not one.
    pub fn from_json(value: &Value) -> Option<Self> {
        let object = value.as_object()?;
        if object.len() != 1 {
            return None;
        }
        let byte_values = object.get(BYTES_MARKER)?.as_array()?;
        byte_values
            .iter()
            .map(|byte_value| {
                byte_value
                    .as_u64()
                    .and_then(|number| u8::try_from(number).ok())
            })
            .collect::<Option<Vec<u8>>>()
            .map(Bytes)
    }

    /// The marker object holding these bytes.
    pub fn into_json(self) -> Value {
        json!({ BYTES_MARKER: self.0 })
    }
}

/// Reads the marker object, so typed request payloads (`protocol::request_types`) can hold bytes.
impl<'de> Deserialize<'de> for Bytes {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let value = Value::deserialize(deserializer)?;
        Bytes::from_json(&value).ok_or_else(|| {
            de::Error::custom(format!("expected a {{ \"{BYTES_MARKER}\": [...] }} object"))
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bytes_round_trip_through_the_marker() {
        let value = Bytes(b"Hi".to_vec()).into_json();
        assert_eq!(value, json!({ "$bytes": [72, 105] }));
        assert_eq!(Bytes::from_json(&value), Some(Bytes(b"Hi".to_vec())));
    }

    #[test]
    fn other_values_are_not_bytes() {
        assert_eq!(Bytes::from_json(&json!("Hi")), None);
        assert_eq!(Bytes::from_json(&json!({ "$bytes": [300] })), None);
        assert_eq!(
            Bytes::from_json(&json!({ "$bytes": [1], "other": 2 })),
            None
        );
    }

    #[test]
    fn bytes_read_from_the_marker_with_serde() {
        let bytes: Bytes = serde_json::from_value(json!({ "$bytes": [72, 105] })).expect("bytes");
        assert_eq!(bytes, Bytes(b"Hi".to_vec()));
        assert!(serde_json::from_value::<Bytes>(json!([72, 105])).is_err());
    }
}
