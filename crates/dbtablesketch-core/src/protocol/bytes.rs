//! File bytes in a message. The protocol sends them as `ArrayBuffer`s (`bytes`, `base`, `other`),
//! which JSON cannot hold, so inside the core's JSON messages they are one marker object,
//! `{ "$bytes": "Hi" }`: a string with one character per byte, each from U+0000 to U+00FF (the
//! byte's value as the character's code point). One string is one allocation, where a list of byte
//! values (`{ "$bytes": [72, 105] }`, still read) is one JSON value per byte: `serialize` of a
//! 7 MiB diagram made 7 million of them. The caller turns the marker into what its transport
//! carries: the native harness writes base64 on the pipe (`{ "$bytes": "SGk=" }`), and the WASM
//! build hands the bytes over beside the JSON. The core itself never encodes base64.

use serde::{Deserialize, Deserializer, de};
use serde_json::{Map, Value, json};

use super::{CoreFailure, ErrorCode};

/// The key of the marker object.
pub const BYTES_MARKER: &str = "$bytes";

/// Bytes read from or written to a message.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Bytes(pub Vec<u8>);

impl Bytes {
    /// The bytes in a marker object (its string or its list of byte values), or `None` when the
    /// value is not one.
    pub fn from_json(value: &Value) -> Option<Self> {
        let object = value.as_object()?;
        if object.len() != 1 {
            return None;
        }
        match object.get(BYTES_MARKER)? {
            Value::String(byte_text) => byte_text
                .chars()
                .map(|character| u8::try_from(u32::from(character)).ok())
                .collect::<Option<Vec<u8>>>()
                .map(Bytes),
            Value::Array(byte_values) => byte_values
                .iter()
                .map(|byte_value| {
                    byte_value
                        .as_u64()
                        .and_then(|number| u8::try_from(number).ok())
                })
                .collect::<Option<Vec<u8>>>()
                .map(Bytes),
            _ => None,
        }
    }

    /// The marker object holding these bytes, as a string of one character per byte.
    pub fn into_json(self) -> Value {
        Self::marker_of(&self.0)
    }

    /// The marker object holding a copy of `bytes`, as a string of one character per byte.
    pub fn marker_of(bytes: &[u8]) -> Value {
        let byte_text: String = bytes.iter().map(|&byte| char::from(byte)).collect();
        json!({ BYTES_MARKER: byte_text })
    }
}

/// The bytes in a field of a request's payload; without them the request is invalid, with
/// `message` as the reason.
pub(crate) fn require_bytes(
    payload: &Map<String, Value>,
    field: &str,
    message: &str,
) -> Result<Vec<u8>, CoreFailure> {
    match payload.get(field).and_then(Bytes::from_json) {
        Some(Bytes(bytes)) => Ok(bytes),
        None => Err(CoreFailure::new(ErrorCode::InvalidRequest, message)),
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
        assert_eq!(value, json!({ "$bytes": "Hi" }));
        assert_eq!(Bytes::from_json(&value), Some(Bytes(b"Hi".to_vec())));
    }

    #[test]
    fn every_byte_value_round_trips_through_the_string_marker() {
        let every_byte: Vec<u8> = (0..=255).collect();
        let value = Bytes(every_byte.clone()).into_json();
        assert_eq!(Bytes::from_json(&value), Some(Bytes(every_byte)));
        // Bytes that are not text in UTF-8 still read back as they were.
        let not_utf8 = vec![0xff, 0xfe, 0x00, 0xc3];
        assert_eq!(
            Bytes::from_json(&Bytes(not_utf8.clone()).into_json()),
            Some(Bytes(not_utf8))
        );
    }

    #[test]
    fn the_list_of_byte_values_is_still_read() {
        assert_eq!(
            Bytes::from_json(&json!({ "$bytes": [72, 105] })),
            Some(Bytes(b"Hi".to_vec()))
        );
    }

    #[test]
    fn other_values_are_not_bytes() {
        assert_eq!(Bytes::from_json(&json!("Hi")), None);
        assert_eq!(Bytes::from_json(&json!({ "$bytes": [300] })), None);
        assert_eq!(Bytes::from_json(&json!({ "$bytes": "\u{100}" })), None);
        assert_eq!(Bytes::from_json(&json!({ "$bytes": 7 })), None);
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
