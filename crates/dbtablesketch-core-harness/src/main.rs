//! Runs the core natively for the conformance suite (decision D1 of the rust-core-editing plan):
//! reads one JSON request per line from standard input, hands it to the core with the current
//! time, and writes each message the core sends back as one line to standard output, flushing
//! after each. File bytes travel on the pipe as `{ "$bytes": "<base64>" }`; the core's own marker
//! holds a list of byte values, and this binary converts between the two.

use std::collections::hash_map::RandomState;
use std::hash::{BuildHasher, Hasher};
use std::io::{self, BufRead, Write};
use std::time::{SystemTime, UNIX_EPOCH};

use base64::Engine;
use base64::engine::general_purpose::STANDARD as BASE64;
use dbtablesketch_core::protocol::{BYTES_MARKER, Bytes};
use dbtablesketch_core::{Core, CoreEnvironment};
use serde_json::{Value, json};

/// The system clock, and random bytes from the standard library's randomly keyed hasher (enough
/// for ids in tests, without a dependency for a random source).
struct SystemEnvironment {
    hasher_keys: RandomState,
    counter: u64,
}

impl CoreEnvironment for SystemEnvironment {
    fn now_milliseconds(&mut self) -> u64 {
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_or(0, |elapsed| {
                u64::try_from(elapsed.as_millis()).unwrap_or(u64::MAX)
            })
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        for chunk in bytes.chunks_mut(8) {
            let mut hasher = self.hasher_keys.build_hasher();
            hasher.write_u64(self.counter);
            self.counter += 1;
            let random = hasher.finish().to_le_bytes();
            chunk.copy_from_slice(&random[..chunk.len()]);
        }
    }
}

/// Turns every `{ "$bytes": "<base64>" }` in an incoming message into the core's marker.
fn decode_bytes(value: &mut Value) {
    match value {
        Value::Object(fields) => {
            if fields.len() == 1
                && let Some(Value::String(text)) = fields.get(BYTES_MARKER)
                && let Ok(bytes) = BASE64.decode(text)
            {
                *value = Bytes(bytes).into_json();
                return;
            }
            fields.values_mut().for_each(decode_bytes);
        }
        Value::Array(items) => items.iter_mut().for_each(decode_bytes),
        _ => {}
    }
}

/// Turns every core marker in an outgoing message into `{ "$bytes": "<base64>" }`.
fn encode_bytes(value: &mut Value) {
    if let Some(Bytes(bytes)) = Bytes::from_json(value) {
        *value = json!({ BYTES_MARKER: BASE64.encode(bytes) });
        return;
    }
    match value {
        Value::Object(fields) => fields.values_mut().for_each(encode_bytes),
        Value::Array(items) => items.iter_mut().for_each(encode_bytes),
        _ => {}
    }
}

fn main() -> io::Result<()> {
    let mut core = Core::new(dbtablesketch_core::VERSION);
    let mut environment = SystemEnvironment {
        hasher_keys: RandomState::new(),
        counter: 0,
    };
    let mut output = io::stdout().lock();
    for line in io::stdin().lock().lines() {
        let line = line?;
        if line.trim().is_empty() {
            continue;
        }
        // A line that is not JSON reaches the core as null, which it logs and drops.
        let mut message = serde_json::from_str(&line).unwrap_or(Value::Null);
        decode_bytes(&mut message);
        for mut outgoing in core.handle_message(&message, &mut environment) {
            encode_bytes(&mut outgoing);
            serde_json::to_writer(&mut output, &outgoing)?;
            output.write_all(b"\n")?;
            output.flush()?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bytes_cross_the_pipe_as_base64() {
        let mut incoming = json!({ "payload": { "bytes": { "$bytes": "SGk=" } } });
        decode_bytes(&mut incoming);
        assert_eq!(
            incoming,
            json!({ "payload": { "bytes": { "$bytes": [72, 105] } } })
        );
        encode_bytes(&mut incoming);
        assert_eq!(
            incoming,
            json!({ "payload": { "bytes": { "$bytes": "SGk=" } } })
        );
    }

    #[test]
    fn random_bytes_differ_between_calls() {
        let mut environment = SystemEnvironment {
            hasher_keys: RandomState::new(),
            counter: 0,
        };
        let mut first = [0; 16];
        let mut second = [0; 16];
        environment.fill_random_bytes(&mut first);
        environment.fill_random_bytes(&mut second);
        assert_ne!(first, second);
    }
}
