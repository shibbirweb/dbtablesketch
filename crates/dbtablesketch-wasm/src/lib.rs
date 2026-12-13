//! The DBTableSketch core as WebAssembly (CR-04, decisions D10 and D11). One crate, two builds
//! with `[profile.wasm-release]` and the `wasm-bindgen` CLI (`scripts/build-wasm.ts`):
//! `core.wasm` without the `import` feature (the document and every request) and `import.wasm`
//! with it (the import parsers).
//!
//! The entry points mirror `dbtablesketch_core::Core`, for the worker to call:
//!
//! - `new WasmCore(appVersion)`
//! - `handleMessage(messageJson, bytes, byteLengths)`: one request as JSON text, with its file
//!   bytes beside it (`bytes.rs`: every `ArrayBuffer` in the message is `{ "$bytes": <index> }`,
//!   `bytes` holds the buffers one after another and `byteLengths` the length of each).
//! - `hasPendingWork()` and `runPendingWork()`: a running job (`import.parse`), one slice of
//!   about 20 ms per call.
//! - `WasmCore.memoryBytes()`: the module's linear memory in bytes.
//!
//! `handleMessage` and `runPendingWork` return `OutgoingMessages`: `messagesJson`, a JSON array
//! of the messages in order, with their bytes the same way in `bytes` and `byteLengths`.

pub mod bytes;
pub mod environment;

use dbtablesketch_core::Core;
use serde_json::Value;
use wasm_bindgen::prelude::wasm_bindgen;

use crate::bytes::{OutgoingBytes, insert_incoming_bytes, take_outgoing_bytes};
use crate::environment::BrowserEnvironment;

/// The bytes in one WebAssembly memory page.
const MEMORY_PAGE_BYTES: usize = 65_536;

/// The messages one call caused, as JSON text, with the bytes they hold beside it.
#[wasm_bindgen]
#[derive(Debug)]
pub struct OutgoingMessages {
    messages_json: String,
    outgoing_bytes: OutgoingBytes,
}

#[wasm_bindgen]
impl OutgoingMessages {
    /// The messages as a JSON array, in the order they happened.
    #[wasm_bindgen(getter, js_name = messagesJson)]
    pub fn messages_json(&self) -> String {
        self.messages_json.clone()
    }

    /// Every buffer the messages hold, one after another.
    #[wasm_bindgen(getter)]
    pub fn bytes(&self) -> Vec<u8> {
        self.outgoing_bytes.bytes.clone()
    }

    /// The length of each buffer, in order of its `{ "$bytes": <index> }`.
    #[wasm_bindgen(getter, js_name = byteLengths)]
    pub fn byte_lengths(&self) -> Vec<u32> {
        self.outgoing_bytes.byte_lengths.clone()
    }
}

impl OutgoingMessages {
    fn from_messages(mut messages: Vec<Value>) -> Self {
        let outgoing_bytes = take_outgoing_bytes(&mut messages);
        Self {
            messages_json: Value::Array(messages).to_string(),
            outgoing_bytes,
        }
    }
}

/// One core instance with its document, for the worker.
#[wasm_bindgen]
#[derive(Debug)]
pub struct WasmCore {
    core: Core,
    environment: BrowserEnvironment,
}

#[wasm_bindgen]
impl WasmCore {
    /// A core with no document open; `app_version` goes into `meta.app_version`.
    #[wasm_bindgen(constructor)]
    pub fn new(app_version: String) -> WasmCore {
        WasmCore {
            core: Core::new(app_version),
            environment: BrowserEnvironment,
        }
    }

    /// Handles one request: its JSON text and its file bytes (see the crate's documentation).
    /// Text that is not JSON reaches the core as `null`, which it logs and drops, as the native
    /// harness does.
    #[wasm_bindgen(js_name = handleMessage)]
    pub fn handle_message(
        &mut self,
        message_json: &str,
        bytes: &[u8],
        byte_lengths: &[u32],
    ) -> OutgoingMessages {
        let mut message = serde_json::from_str(message_json).unwrap_or(Value::Null);
        insert_incoming_bytes(&mut message, bytes, byte_lengths);
        OutgoingMessages::from_messages(self.core.handle_message(&message, &mut self.environment))
    }

    /// Whether a job is running, so the worker should call `runPendingWork` when idle.
    #[wasm_bindgen(js_name = hasPendingWork)]
    pub fn has_pending_work(&self) -> bool {
        self.core.has_pending_work()
    }

    /// Advances the oldest running job by one slice and returns the messages it caused.
    #[wasm_bindgen(js_name = runPendingWork)]
    pub fn run_pending_work(&mut self) -> OutgoingMessages {
        OutgoingMessages::from_messages(self.core.run_pending_work(&mut self.environment))
    }

    /// The module's linear memory in bytes (for the memory panel, CR-04.11); 0 outside
    /// WebAssembly.
    #[wasm_bindgen(js_name = memoryBytes)]
    pub fn memory_bytes() -> f64 {
        #[cfg(target_arch = "wasm32")]
        let pages = core::arch::wasm32::memory_size(0);
        #[cfg(not(target_arch = "wasm32"))]
        let pages = 0_usize;
        (pages * MEMORY_PAGE_BYTES) as f64
    }
}
