# wasm-opt flags against no wasm-opt (part 3)

Written by `try-wasm-opt-flags.ts` on 2026-12-12, wasm-opt wasm-opt version 132 (version_132) (npm binaryen 132.0.0, run as `bun node_modules/binaryen/bin/wasm-opt`). Each stand-in is built once with build B's profile (`opt-level = "z"`, `lto`, `codegen-units = 1`, `panic = "abort"`, `strip`) and run through wasm-bindgen; each row runs `wasm-opt` with its flags (and the target feature flags) on a copy of that output. Gzip is level 9, brotli quality 11. Against no wasm-opt: positive is larger.

| Module | wasm-opt flags | Raw | Gzip | Brotli | Gzip against no wasm-opt | Raw against no wasm-opt | wasm-opt s |
|---|---|---:|---:|---:|---:|---:|---:|
| import.wasm stand-in (build E's settings) | no wasm-opt | 1,721,409 | 530,317 | 404,332 | 0 | 0 | none |
| import.wasm stand-in (build E's settings) | `-Oz` | 1,587,113 | 562,156 | 434,518 | +31,839 | -134,296 | 16.6 |
| import.wasm stand-in (build E's settings) | `-Oz --converge` | 1,586,531 | 558,911 | 430,786 | +28,594 | -134,878 | 34.8 |
| import.wasm stand-in (build E's settings) | `-Os` | 1,626,169 | 561,996 | 433,435 | +31,679 | -95,240 | 15.1 |
| import.wasm stand-in (build E's settings) | `-O2` | 1,647,548 | 564,370 | 433,120 | +34,053 | -73,861 | 12.4 |
| import.wasm stand-in (build E's settings) | `-O1` | 1,678,435 | 527,694 | 402,921 | -2,623 | -42,974 | 4.3 |
| core.wasm stand-in, step 3 | no wasm-opt | 393,570 | 123,148 | 100,566 | 0 | 0 | none |
| core.wasm stand-in, step 3 | `-Oz` | 355,446 | 137,721 | 109,307 | +14,573 | -38,124 | 5.9 |
| core.wasm stand-in, step 3 | `-Oz --converge` | 355,239 | 137,514 | 108,589 | +14,366 | -38,331 | 9.1 |
| core.wasm stand-in, step 3 | `-Os` | 361,161 | 137,525 | 109,210 | +14,377 | -32,409 | 5.2 |
| core.wasm stand-in, step 3 | `-O2` | 366,455 | 139,018 | 109,759 | +15,870 | -27,115 | 4.5 |
| core.wasm stand-in, step 3 | `-O1` | 381,765 | 123,039 | 100,867 | -109 | -11,805 | 1.3 |
