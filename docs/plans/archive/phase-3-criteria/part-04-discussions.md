# Part 4: Discussions

## Goal

Talking about a diagram is specified: where threads hang, who may write, who sees them.

## Read first

1. This plan's README and part 3's Handoff.
2. DS and RT-03 in `docs/plans/02-feature-inventory.md` (`grep -n`), Discussions in `docs/plans/06-data-model.md`.
3. Part 1's rights matrix.
4. The files the Code section names.

## Known facts

- Threads are the server's and not part of the document; objects have ids that outlive a rename; a public visitor never sees that threads exist (DS-07).
- Live messages go over the socket of D26 to everybody who may open the diagram: threads need level view to read (row A1), and a shared view or an embed has no socket.
- Notifications have two kinds so far and go only to confirmed addresses (D25); this part adds a mention and a reply.
- A deleted object can come back by an undo or a restored version (D26): say what its thread does then.
- Begin with the check runs of the branch's newest commit (the handover after `e13715f5`; its push cancels the run of the one before).

## Code

Files: `docs/plans/acceptance/05-sharing-teams.md`, `acceptance/README.md`, `docs/plans/06-data-model.md`, `11-ui-architecture.md`.

1. **DS-01 to DS-05**: starting, anchors, badges, unread, resolving, an object that is deleted.
2. **DS-06 to DS-08**: who comments, what a public or embedded view may not even hint at, hiding.
3. **RT-03** and the mails of part 2 for a mention and a reply.
4. **Text**: what formatting a comment has, and that nothing in it runs.

## Steps

1. `git pull` on `docs/phase-3-criteria`; `bun install` if `bun.lock` changed.
2. Follow the Code section.
3. Run the local checks the README names, then `cargo clean` when Rust changed.
4. Tick this part, rewrite Handoff, commit, push, wait for CI on the head commit and fix what this part broke.

## Done when

- DS-01 to DS-08 and RT-03 have criteria.
- Every check on the head commit passes.

## Review before ending

- No em-dash characters.
- A test for DS-07 looks at the whole answer of every shared request.
- Tick this part in README Status and rewrite README Handoff.
