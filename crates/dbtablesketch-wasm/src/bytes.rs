//! File bytes beside the JSON text. Inside the core a message holds bytes as its marker,
//! `{ "$bytes": "Hi" }`, one character per byte (`dbtablesketch_core::protocol::Bytes`), which
//! would still be slow to write and read as JSON text for a large file (and escapes control
//! bytes). So across the WebAssembly boundary
//! every `ArrayBuffer` in a message is replaced by `{ "$bytes": <index> }`, and the buffers travel
//! beside the JSON as one byte array of them all, one after another, plus the length of each:
//! buffer `index` is `byte_lengths[index]` bytes, starting after the ones before it. Messages
//! from the core come back the same way.

use dbtablesketch_core::protocol::{BYTES_MARKER, Bytes};
use serde_json::{Value, json};

/// The buffer index in a `{ "$bytes": <index> }` object, or `None` when the value is not one.
fn buffer_index(value: &Value) -> Option<usize> {
    let object = value.as_object()?;
    if object.len() != 1 {
        return None;
    }
    let index = object.get(BYTES_MARKER)?.as_u64()?;
    usize::try_from(index).ok()
}

/// The buffers in `bytes`, cut at `byte_lengths`; `None` when the lengths add up to more than
/// there is.
fn split_buffers<'bytes>(bytes: &'bytes [u8], byte_lengths: &[u32]) -> Option<Vec<&'bytes [u8]>> {
    let mut buffers = Vec::with_capacity(byte_lengths.len());
    let mut start = 0_usize;
    for &byte_length in byte_lengths {
        let end = start.checked_add(usize::try_from(byte_length).ok()?)?;
        buffers.push(bytes.get(start..end)?);
        start = end;
    }
    Some(buffers)
}

fn replace_buffer_indexes(value: &mut Value, buffers: &[&[u8]]) {
    if let Some(buffer) = buffer_index(value).and_then(|index| buffers.get(index)) {
        *value = Bytes::marker_of(buffer);
        return;
    }
    match value {
        Value::Object(fields) => fields
            .values_mut()
            .for_each(|field| replace_buffer_indexes(field, buffers)),
        Value::Array(items) => items
            .iter_mut()
            .for_each(|item| replace_buffer_indexes(item, buffers)),
        _ => {}
    }
}

/// Turns every `{ "$bytes": <index> }` in an incoming message into the core's marker holding
/// that buffer. An index with no buffer, or lengths that do not fit `bytes`, leave the object as
/// it is, so the core reports the payload as invalid.
pub fn insert_incoming_bytes(message: &mut Value, bytes: &[u8], byte_lengths: &[u32]) {
    if let Some(buffers) = split_buffers(bytes, byte_lengths) {
        replace_buffer_indexes(message, &buffers);
    }
}

/// The bytes taken out of outgoing messages: every buffer one after another, and each length.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct OutgoingBytes {
    /// The buffers, one after another.
    pub bytes: Vec<u8>,
    /// Each buffer's length, in order of its index.
    pub byte_lengths: Vec<u32>,
}

impl OutgoingBytes {
    fn take_from(&mut self, value: &mut Value) {
        if let Some(Bytes(buffer)) = Bytes::from_json(value) {
            let index = self.byte_lengths.len();
            // WebAssembly's memory is 32-bit, so a buffer always fits a `u32` length.
            self.byte_lengths
                .push(u32::try_from(buffer.len()).unwrap_or(u32::MAX));
            self.bytes.extend_from_slice(&buffer);
            *value = json!({ BYTES_MARKER: index });
            return;
        }
        match value {
            Value::Object(fields) => fields.values_mut().for_each(|field| self.take_from(field)),
            Value::Array(items) => items.iter_mut().for_each(|item| self.take_from(item)),
            _ => {}
        }
    }
}

/// Replaces every core marker in `messages` with `{ "$bytes": <index> }` and returns the bytes.
pub fn take_outgoing_bytes(messages: &mut [Value]) -> OutgoingBytes {
    let mut outgoing = OutgoingBytes::default();
    for message in messages {
        outgoing.take_from(message);
    }
    outgoing
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn incoming_indexes_become_the_core_marker() {
        let mut message = json!({
            "payload": { "bytes": { "$bytes": 1 }, "base": { "$bytes": 0 }, "name": "Blog" }
        });
        insert_incoming_bytes(&mut message, b"HiThere", &[2, 5]);
        assert_eq!(
            message,
            json!({
                "payload": {
                    "bytes": { "$bytes": "There" },
                    "base": { "$bytes": "Hi" },
                    "name": "Blog"
                }
            })
        );
    }

    #[test]
    fn incoming_indexes_without_a_buffer_stay_as_they_are() {
        let mut message = json!({ "payload": { "bytes": { "$bytes": 3 } } });
        insert_incoming_bytes(&mut message, b"Hi", &[2]);
        assert_eq!(message, json!({ "payload": { "bytes": { "$bytes": 3 } } }));
        insert_incoming_bytes(&mut message, b"Hi", &[5]);
        assert_eq!(message, json!({ "payload": { "bytes": { "$bytes": 3 } } }));
    }

    #[test]
    fn outgoing_markers_become_indexes_with_the_bytes_beside_them() {
        let mut messages = vec![
            json!({ "result": { "bytes": { "$bytes": [72, 105] } } }),
            json!({ "event": [{ "$bytes": [] }, { "$bytes": [33] }] }),
        ];
        let outgoing = take_outgoing_bytes(&mut messages);
        assert_eq!(
            messages,
            vec![
                json!({ "result": { "bytes": { "$bytes": 0 } } }),
                json!({ "event": [{ "$bytes": 1 }, { "$bytes": 2 }] }),
            ]
        );
        assert_eq!(
            outgoing,
            OutgoingBytes {
                bytes: b"Hi!".to_vec(),
                byte_lengths: vec![2, 0, 1],
            }
        );
    }

    #[test]
    fn bytes_round_trip_through_the_boundary() {
        let mut messages = vec![json!({ "bytes": { "$bytes": [1, 2, 3] } })];
        let outgoing = take_outgoing_bytes(&mut messages);
        insert_incoming_bytes(&mut messages[0], &outgoing.bytes, &outgoing.byte_lengths);
        assert_eq!(
            messages,
            vec![json!({ "bytes": { "$bytes": "\u{1}\u{2}\u{3}" } })]
        );
        assert_eq!(
            Bytes::from_json(&messages[0]["bytes"]),
            Some(Bytes(vec![1, 2, 3]))
        );
    }
}
