---
name: dochub
description: >
  Serve local HTML/Markdown artifacts through the dochub hub on 127.0.0.1:8747 instead of
  ad-hoc http.server ports. Use when creating review pages, mockups, reports, simulators,
  or any local browser-facing document; when the user mentions dochub, DocHub, port 8747,
  or asks to archive/restore/remove served docs across workspaces or terminal sessions.
---

# dochub

Read and follow [rules/dochub.md](rules/dochub.md).

The user can select text on a served page and comment on it. When they say they left comments, run
`dochub comments list --org … --workspace … --slug …` (`--json` for all fields), make the changes,
then run `dochub comments resolve <id>` for each one you handled.

After writing durable HTML/MD files:

1. `dochub up`
2. `dochub add --org … --workspace … --slug … --path <abs> --title "…" --summary "…" --mount`
3. Give the user **Open URL**, **Hub URL**, and the absolute **Path** (filesystem). The hub and each live page also show path/id/kind metadata; do not omit Path in chat.

Never invent a new port. Active vs Archived only — archive is recoverable; `rm` deletes.
For Agent-Native `plan.mdx` folders, register with `dochub add` and use hub **Open** or `dochub plan open` (Plan bridge — not raw HTML).
