//! Runs the core natively for the conformance suite (decision D1 of the rust-core-editing plan):
//! reads one JSON request per line from standard input, hands it to the core with the current
//! time, and writes each message the core sends back as one line to standard output, flushing
//! after each. File bytes travel on the pipe as `{ "$bytes": "<base64>" }`; the core's own marker
//! holds a list of byte values, and this binary converts between the two.
//!
//! While a job runs (an import), the binary hands the core every message already waiting and
//! otherwise calls `run_pending_work`, so a `cancel` that arrives mid-parse reaches the core
//! between two slices of the job. Standard input is read on a thread of its own for that, since
//! reading it blocks.

use std::collections::hash_map::RandomState;
use std::hash::{BuildHasher, Hasher};
use std::io::{self, BufRead, Write};
use std::sync::mpsc::{self, Receiver, TryRecvError};
use std::thread;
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

/// Writes each message as one line and flushes after each.
fn write_messages(output: &mut impl Write, messages: Vec<Value>) -> io::Result<()> {
    for mut outgoing in messages {
        encode_bytes(&mut outgoing);
        serde_json::to_writer(&mut *output, &outgoing)?;
        output.write_all(b"\n")?;
        output.flush()?;
    }
    Ok(())
}

/// Reads standard input line by line on a thread of its own; the receiver ends when the input
/// does.
fn read_input_lines() -> Receiver<io::Result<String>> {
    let (sender, receiver) = mpsc::channel();
    thread::spawn(move || {
        for line in io::stdin().lock().lines() {
            if sender.send(line).is_err() {
                break;
            }
        }
    });
    receiver
}

/// The next input line: one already waiting while a job runs (`None` when none is), otherwise
/// the next one to arrive. `Ok(None)` with no job running means the input ended.
fn next_input_line(
    input_lines: &Receiver<io::Result<String>>,
    is_job_running: bool,
) -> io::Result<Option<String>> {
    if is_job_running {
        return match input_lines.try_recv() {
            Ok(line) => line.map(Some),
            Err(TryRecvError::Empty | TryRecvError::Disconnected) => Ok(None),
        };
    }
    match input_lines.recv() {
        Ok(line) => line.map(Some),
        Err(_) => Ok(None),
    }
}

fn main() -> io::Result<()> {
    let mut core = Core::new(dbtablesketch_core::VERSION);
    let mut environment = SystemEnvironment {
        hasher_keys: RandomState::new(),
        counter: 0,
    };
    let mut output = io::stdout().lock();
    let input_lines = read_input_lines();
    loop {
        let is_job_running = core.has_pending_work();
        let Some(line) = next_input_line(&input_lines, is_job_running)? else {
            if !is_job_running {
                return Ok(());
            }
            write_messages(&mut output, core.run_pending_work(&mut environment))?;
            continue;
        };
        if line.trim().is_empty() {
            continue;
        }
        // A line that is not JSON reaches the core as null, which it logs and drops.
        let mut message = serde_json::from_str(&line).unwrap_or(Value::Null);
        decode_bytes(&mut message);
        write_messages(&mut output, core.handle_message(&message, &mut environment))?;
    }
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
