# Worktree progress files

Parallel work runs in git worktrees (AGENTS.md, Parallel work): the main
folder is the adviser and keeps [../PROGRESS.md](../PROGRESS.md); each
worktree records its own progress here, in one file named after its feature,
so the sessions never edit the same file.

A worktree session creates its file with its first commit and updates it in
every commit after that. The adviser folds the file's notes into
`PROGRESS.md` when the pull request merges, and deletes the file once the
worktree is finished.

## Format

```markdown
# <Feature name> (<feature IDs>, #<issue>)

**Last updated:** YYYY-MM-DD

| | |
| --- | --- |
| **Worktree** | `worktrees/<name>` |
| **Branch** | `<branch>` |
| **Owned folders** | the folders this worktree may change |
| **Pull request** | #<number> or none yet |
| **Status** | in progress, in review, or ready to merge |

## Next up

1. ...

## Update log

- YYYY-MM-DD: one line per commit: what changed and why.
```
