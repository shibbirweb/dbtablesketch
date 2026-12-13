//! The clock and random bytes for the core in a browser (CR-03.11: the core reads neither
//! itself). Both come from JavaScript globals that a Web Worker and Bun have: `Date.now` and
//! `crypto.getRandomValues`.

use dbtablesketch_core::CoreEnvironment;
use wasm_bindgen::prelude::wasm_bindgen;

#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_namespace = Date, js_name = now)]
    fn date_now() -> f64;

    #[wasm_bindgen(js_namespace = crypto, js_name = getRandomValues)]
    fn get_random_values(bytes: &mut [u8]);
}

/// How many random bytes one `getRandomValues` call fetches for later ids.
const RANDOM_POOL_BYTES: usize = 4096;

/// `CoreEnvironment` on the JavaScript globals of the worker the module runs in. Random bytes
/// come from a pool filled 4 KiB at a time: a large import or paste makes tens of thousands of
/// ids, 16 random bytes each, and a call into JavaScript for each was a large part of it.
#[derive(Debug, Default)]
pub struct BrowserEnvironment {
    random_pool: Vec<u8>,
    /// The first byte of the pool not handed out yet.
    pool_position: usize,
}

impl CoreEnvironment for BrowserEnvironment {
    fn now_milliseconds(&mut self) -> u64 {
        // `Date.now` is a whole number of milliseconds well inside `u64`.
        date_now().max(0.0) as u64
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        if bytes.len() > RANDOM_POOL_BYTES {
            // `getRandomValues` fills at most 65,536 bytes per call.
            for chunk in bytes.chunks_mut(65_536) {
                get_random_values(chunk);
            }
            return;
        }
        if self.random_pool.len() - self.pool_position < bytes.len() {
            self.random_pool.resize(RANDOM_POOL_BYTES, 0);
            get_random_values(&mut self.random_pool);
            self.pool_position = 0;
        }
        let end = self.pool_position + bytes.len();
        bytes.copy_from_slice(&self.random_pool[self.pool_position..end]);
        self.pool_position = end;
    }
}
