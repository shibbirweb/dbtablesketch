# Part 2: Headers, image and versions on the server

## Goal

Everything the shared pages need from the server is there, and no page can be framed that should not be.

## Read first

1. This plan's README and part 1's Handoff.
2. SH-01.7, SH-03.3, SH-04.2 and SH-04.3 in `docs/plans/acceptance/05-sharing-teams.md` (`grep -n`), VH-06.2 in `docs/plans/acceptance/02-diagrams-and-storage.md` (`grep -n`).
3. The files the Code section names.

## Known facts

- The server sends only SV-01.12's two headers today. The app's pages are files of the build (`assets.rs`, `routes.rs`), redirected to `/login` when signed out but for a list of paths (SV-04.14).
- Thumbnails are the pattern for an uploaded image with a revision (SV-06.13, SV-06.14); versions are read in `features/versions/`.
- `/draw` (#988) is a page that opens signed out by a setting: `page_redirect` in `routes.rs`; `/s/` and `/embed/` open always. The build has one page file for each dynamic route or a fallback: look at how `/d/<id>` and `/draw/d/<id>` are served before adding two more.
- A 404 for the image and for a version is part 1's answer, `NOT_SHARED_MESSAGE`, so nothing tells a share id without an image from a wrong one but SH-04.3's own code, which is the same `not_found`.
- `ETag`s: the image needs one of its own, since a new link or a second upload at one revision may hold other bytes; a version never changes.

## Code

Files: `crates/dbtablesketch-server/src/` (`features/sharing/`, `routes.rs`, `assets.rs`), a migration for the image, `tests/`.

1. **`/s/` and `/embed/`** open signed out; every page and asset answer gets the headers of SH-03.3, `/embed/` pages the open ones; `X-Robots-Tag: noindex` on the shared pages, the embed and `/api/shared/`.
2. **The share image**: `PUT .../share-image?revision=` for the owner of a public diagram, its three refusals, `GET /api/shared/{share_id}/image.png`; gone with the share id, also with New link.
3. **Shared versions** (VH-06.2): the list with three fields and one version's document.
4. **Tests**: the headers on each path the criterion names, on an unknown path and on an error; the image's bytes, size and order of revisions; versions after going private.

## Steps

1. `git pull` on `feat/sharing`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- SH-01.7, SH-03.3, SH-04.3 and VH-06.2 have Rust tests, and SH-04.2's requests too.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- The landing page's headers and the health check did not change.
- Tick this part in README Status and rewrite README Handoff.
