# The DBTableSketch server image (SV-02): the app built in server mode, embedded in the release
# `dbtablesketch` binary, on a runtime image with no shell. Build from the repository root:
#
#     docker build -t dbtablesketch .
#     docker run -p 8080:8080 -v dbtablesketch-data:/data dbtablesketch
#
# Base images are pinned by digest, read with `docker buildx imagetools inspect <name:tag>`.
# The Rust image's tag matches `rust-toolchain.toml`, Bun's matches `packageManager` in
# `package.json`, and the runtime's Debian release matches the builder's, so the glibc binary
# runs there.

FROM oven/bun:1.4.4@sha256:1d22548f177f4ff38e0c15baa3c2c46c6c2060ba2d1bc573bb4720b407548f1d AS bun

FROM rust:1.100.1-slim-bookworm@sha256:e7e97f5b70b6b2ddad4aa07a235d2cf56863618ea254483aebf9e93fbac6f3bc AS build
ARG TARGETARCH
# The app channel (`dev`, `beta` or `stable`), shown in the app and deciding the design preview.
ARG APP_CHANNEL=dev
# SV-09.1: the commit the image is built from and, for a release image, its release tag
# (`v<version>`), which give the source link. The build has no `.git` to ask (`.dockerignore`).
ARG REVISION=unknown
ARG RELEASE_TAG=
WORKDIR /source

# Bun from its pinned image rather than an install script.
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
RUN ln -s bun /usr/local/bin/bunx

# The toolchain `rust-toolchain.toml` names, with the WebAssembly target, as CI installs it.
COPY rust-toolchain.toml ./
RUN rustup toolchain install

COPY . .

# The workspaces' packages, exactly as `bun.lock` pins them.
RUN --mount=type=cache,id=bun-install-cache,target=/root/.bun/install/cache,sharing=locked \
    bun install --frozen-lockfile

# The core's two WebAssembly modules (CR-04.1) with the wasm-bindgen CLI the crate pins,
# installed only when its sha256 equals the committed one.
RUN --mount=type=cache,id=cargo-registry-${TARGETARCH},target=/usr/local/cargo/registry,sharing=locked \
    --mount=type=cache,id=cargo-target-${TARGETARCH},target=/source/target,sharing=locked \
    bun scripts/ci/install-wasm-bindgen.ts /opt/wasm-bindgen \
    && cd apps/web \
    && WASM_BINDGEN="$(find /opt/wasm-bindgen -name wasm-bindgen -type f)" bun run build:wasm

# SV-02.1: the app built with PUBLIC_APP_MODE=server (`build:server`) into `apps/web/build`.
RUN cd apps/web \
    && PUBLIC_APP_CHANNEL="$APP_CHANNEL" PUBLIC_APP_COMMIT="$REVISION" PUBLIC_APP_RELEASE_TAG="$RELEASE_TAG" \
    bun run build:server

# SV-02.1: the server in release mode; rust-embed embeds `apps/web/build` as it compiles. The
# binary is copied out of the cached `target/`, which is not part of the layer. SV-08.5: the
# server learns its channel from `DBTABLESKETCH_CHANNEL`, so only a release image asks for updates.
RUN --mount=type=cache,id=cargo-registry-${TARGETARCH},target=/usr/local/cargo/registry,sharing=locked \
    --mount=type=cache,id=cargo-target-${TARGETARCH},target=/source/target,sharing=locked \
    DBTABLESKETCH_CHANNEL="$APP_CHANNEL" DBTABLESKETCH_COMMIT="$REVISION" DBTABLESKETCH_RELEASE_TAG="$RELEASE_TAG" \
    cargo build -p dbtablesketch-server --release --locked \
    && cp target/release/dbtablesketch /usr/local/bin/dbtablesketch

# SV-02.3: the data folder, made here since the runtime image has no shell to make it.
RUN mkdir -p /data

FROM gcr.io/distroless/cc-debian12:nonroot@sha256:9dac0a79194e45a7da0158a9c6da57b217585af0786db3845d1f0ec1a0dd182f AS runtime

# SV-02.8: the OCI labels; CI and the release pass the real version and commit.
ARG VERSION=0.0.0
ARG REVISION=unknown
LABEL org.opencontainers.image.title="DBTableSketch" \
      org.opencontainers.image.description="Self-hosted database diagram (ER diagram) editor: draw tables on a canvas or write DBML" \
      org.opencontainers.image.source="https://github.com/shibbirweb/dbtablesketch" \
      org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.revision="${REVISION}" \
      org.opencontainers.image.licenses="AGPL-3.0-only"

COPY --from=build /usr/local/bin/dbtablesketch /usr/local/bin/dbtablesketch

# SV-02.3: a fresh named volume starts with the folder's owner, the non-root user below.
COPY --from=build --chown=65532:65532 /data /data

# SV-02.4: everything the server keeps lives in the one volume, and it listens on 0.0.0.0:8080.
# SV-08.6: DBTABLESKETCH_INSTALL_METHOD=docker makes the update check offer `docker pull`.
ENV DBTABLESKETCH_DATA_DIR=/data \
    DBTABLESKETCH_HOST=0.0.0.0 \
    DBTABLESKETCH_PORT=8080 \
    DBTABLESKETCH_INSTALL_METHOD=docker
VOLUME /data
EXPOSE 8080

# SV-02.3: a numeric user other than 0 (distroless's `nonroot`).
USER 65532:65532

# SV-02.5: the binary asks its own `/api/health` with the settings above; no shell or other tool.
HEALTHCHECK --interval=10s --timeout=5s --start-period=10s --retries=3 \
    CMD ["/usr/local/bin/dbtablesketch", "healthcheck"]

ENTRYPOINT ["/usr/local/bin/dbtablesketch"]
