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

/// `CoreEnvironment` on the JavaScript globals of the worker the module runs in.
#[derive(Debug, Default)]
pub struct BrowserEnvironment;

impl CoreEnvironment for BrowserEnvironment {
    fn now_milliseconds(&mut self) -> u64 {
        // `Date.now` is a whole number of milliseconds well inside `u64`.
        date_now().max(0.0) as u64
    }

    fn fill_random_bytes(&mut self, bytes: &mut [u8]) {
        // `getRandomValues` fills at most 65,536 bytes per call.
        for chunk in bytes.chunks_mut(65_536) {
            get_random_values(chunk);
        }
    }
}
