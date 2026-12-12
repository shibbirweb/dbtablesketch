# How `.wasm` files are served (part 3)

Written by `check-wasm-serving.ts` on 2026-12-12. Each file is requested with curl and `User-Agent: wasm-serving-check`, once with the plan's `Accept-Encoding: gzip, br` and once with Chrome's `Accept-Encoding: gzip, deflate, br, zstd`; the responses are saved in `~/prefetch/dbtablesketch/wasm-bundle-size/serving/`. Received is the body as it arrived; decoded is that body after undoing its content encoding; gzip 9 and brotli 11 are the decoded file compressed as the spike measures sizes. Streaming type says whether the content type is `application/wasm`, which `WebAssembly.instantiateStreaming` needs.

| Host | File | Accept-Encoding | Status | Server | Content-Type | Content-Encoding | Content-Length | Received | Decoded | Gzip 9 of decoded | Brotli 11 of decoded | Streaming type |
|---|---|---|---|---|---|---|---:|---:|---:|---:|---:|---|
| GitHub Pages (`webassembly.github.io`) | [`libwabt.wasm`](https://webassembly.github.io/wabt/demo/libwabt.wasm) | `gzip, br` | 200 | GitHub.com | `application/wasm` | gzip | 212896 | 212,896 | 628,731 | 210,419 | 157,876 | yes |
| GitHub Pages (`webassembly.github.io`) | [`libwabt.wasm`](https://webassembly.github.io/wabt/demo/libwabt.wasm) | `gzip, deflate, br, zstd` | 200 | GitHub.com | `application/wasm` | gzip | 212896 | 212,896 | 628,731 | 210,419 | 157,876 | yes |
| GitHub Pages, custom domain without a proxy (`www.egui.rs`, redirected from `emilk.github.io/egui/`) | [`egui_demo_app_bg.wasm`](https://www.egui.rs/egui_demo_app_bg.wasm) | `gzip, br` | 200 | GitHub.com | `application/wasm` | gzip | 4575597 | 4,575,597 | 12,116,090 | 4,540,675 | 3,111,130 | yes |
| GitHub Pages, custom domain without a proxy (`www.egui.rs`, redirected from `emilk.github.io/egui/`) | [`egui_demo_app_bg.wasm`](https://www.egui.rs/egui_demo_app_bg.wasm) | `gzip, deflate, br, zstd` | 200 | GitHub.com | `application/wasm` | gzip | 4575597 | 4,575,597 | 12,116,090 | 4,540,675 | 3,111,130 | yes |
| GitHub Pages (`mdn.github.io`), an 83 byte file | [`simple.wasm`](https://mdn.github.io/webassembly-examples/js-api-examples/simple.wasm) | `gzip, br` | 200 | GitHub.com | `application/wasm` | none | 83 | 83 | 83 | 93 | 74 | yes |
| GitHub Pages (`mdn.github.io`), an 83 byte file | [`simple.wasm`](https://mdn.github.io/webassembly-examples/js-api-examples/simple.wasm) | `gzip, deflate, br, zstd` | 200 | GitHub.com | `application/wasm` | none | 83 | 83 | 83 | 93 | 74 | yes |
| Cloudflare in front of GitHub Pages (`sql.js.org`, redirected from `sql-js.github.io/sql.js/`), our setup | [`sql-wasm.wasm`](https://sql.js.org/dist/sql-wasm.wasm) | `gzip, br` | 200 | cloudflare | `application/wasm` | gzip | 340201 | 340,201 | 688,280 | 336,470 | 290,779 | yes |
| Cloudflare in front of GitHub Pages (`sql.js.org`, redirected from `sql-js.github.io/sql.js/`), our setup | [`sql-wasm.wasm`](https://sql.js.org/dist/sql-wasm.wasm) | `gzip, deflate, br, zstd` | 200 | cloudflare | `application/wasm` | gzip | 340201 | 340,201 | 688,280 | 336,470 | 290,779 | yes |
| Cloudflare (`cdnjs.cloudflare.com`) | [`sql-wasm.wasm`](https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/sql-wasm.wasm) | `gzip, br` | 200 | cloudflare | `application/wasm` | br | 277332 | 277,332 | 655,300 | 320,454 | 277,332 | yes |
| Cloudflare (`cdnjs.cloudflare.com`) | [`sql-wasm.wasm`](https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/sql-wasm.wasm) | `gzip, deflate, br, zstd` | 200 | cloudflare | `application/wasm` | br | 277332 | 277,332 | 655,300 | 320,454 | 277,332 | yes |
| Cloudflare (`unpkg.com`) | [`sql-wasm.wasm`](https://unpkg.com/sql.js@1.10.3/dist/sql-wasm.wasm) | `gzip, br` | 200 | cloudflare | `application/wasm` | gzip | none | 321,497 | 655,300 | 320,454 | 277,332 | yes |
| Cloudflare (`unpkg.com`) | [`sql-wasm.wasm`](https://unpkg.com/sql.js@1.10.3/dist/sql-wasm.wasm) | `gzip, deflate, br, zstd` | 200 | cloudflare | `application/wasm` | gzip | none | 321,769 | 655,300 | 320,454 | 277,332 | yes |
| Our site (`shibbir.me`, Cloudflare in front of GitHub Pages), a `.js` file as the reference | [`start.DUSFMBHj.js`](https://shibbir.me/dbtablesketch/app/_app/immutable/entry/start.DUSFMBHj.js) | `gzip, br` | 200 | cloudflare | `application/javascript; charset=utf-8` | gzip | 339 | 339 | 653 | 339 | 310 | no |
| Our site (`shibbir.me`, Cloudflare in front of GitHub Pages), a `.js` file as the reference | [`start.DUSFMBHj.js`](https://shibbir.me/dbtablesketch/app/_app/immutable/entry/start.DUSFMBHj.js) | `gzip, deflate, br, zstd` | 200 | cloudflare | `application/javascript; charset=utf-8` | gzip | 339 | 339 | 653 | 339 | 310 | no |

## Received against gzip 9 and brotli 11

Received bytes over the spike's own measure of the same encoding (gzip 9 or brotli 11 of the decoded file); 1.000 means the host compresses as tightly as the spike's numbers assume.

| File | Accept-Encoding | Content-Encoding | Received over the spike's measure |
|---|---|---|---:|
| `libwabt.wasm` | `gzip, br` | gzip | 1.012 |
| `libwabt.wasm` | `gzip, deflate, br, zstd` | gzip | 1.012 |
| `egui_demo_app_bg.wasm` | `gzip, br` | gzip | 1.008 |
| `egui_demo_app_bg.wasm` | `gzip, deflate, br, zstd` | gzip | 1.008 |
| `simple.wasm` | `gzip, br` | none | not comparable |
| `simple.wasm` | `gzip, deflate, br, zstd` | none | not comparable |
| `sql-wasm.wasm` | `gzip, br` | gzip | 1.011 |
| `sql-wasm.wasm` | `gzip, deflate, br, zstd` | gzip | 1.011 |
| `sql-wasm.wasm` | `gzip, br` | br | 1.000 |
| `sql-wasm.wasm` | `gzip, deflate, br, zstd` | br | 1.000 |
| `sql-wasm.wasm` | `gzip, br` | gzip | 1.003 |
| `sql-wasm.wasm` | `gzip, deflate, br, zstd` | gzip | 1.004 |
| `start.DUSFMBHj.js` | `gzip, br` | gzip | 1.000 |
| `start.DUSFMBHj.js` | `gzip, deflate, br, zstd` | gzip | 1.000 |

## Documentation

- https://developers.cloudflare.com/speed/optimization/content/compression/index.md: the lines that decide it:
  - "If supported by visitors' web browsers, Cloudflare will return Gzip, Brotli, or Zstandard-encoded responses for the following content types:"
  - "application/wasm"
  - "If your origin server responds to a Cloudflare request using Brotli/Gzip compression, we will keep the same compression in the response sent to the website visitor if:"
  - "- You do not enable Cloudflare features that change the response content (refer to [Notes about end-to-end compression](#notes-about-end-to-end-compression) for details)."
  - "Cloudflare's reverse proxy can also convert between compressed formats and uncompressed formats. Cloudflare can receive content from your origin server with Brotli or Gzip compression and serve it to visitors uncompressed (or vice versa), independently of caching."
  - "- Free Plan: Content is compressed by default using Zstandard."
  - "- Pro and Business Plans: Content is compressed by default using Brotli."
  - "- Enterprise Plan: Content is compressed by default using Gzip."
  - "On all plans, Cloudflare requests content from the origin server using the `accept-encoding: br, gzip` header. This means that Cloudflare asks the origin to send the content compressed using Brotli or Gzip, depending on which method the origin server supports."
- https://docs.github.com/api/article/body?pathname=/en/pages/getting-started-with-github-pages/what-is-github-pages: no line mentions gzip, compression, MIME or content type.
- https://docs.github.com/api/article/body?pathname=/en/pages/getting-started-with-github-pages/github-pages-limits: no line mentions gzip, compression, MIME or content type.
- https://docs.github.com/api/article/body?pathname=/en/pages/configuring-a-custom-domain-for-your-github-pages-site/about-custom-domains-and-github-pages: no line mentions gzip, compression, MIME or content type.
