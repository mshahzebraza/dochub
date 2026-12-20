# Changelog

## Unreleased

- **Public-host mode:** set `DOCHUB_PUBLIC_HOST` to serve documents on a public name, for example through a tunnel. That name gets read-only document pages and nothing else: no hub, API, comments, file paths, dotfiles, or plan/recap and archived documents. Any host name that is neither public nor local gets 403. Unset by default, with no change in behavior.
- `DOCHUB_BIND` sets the listen address (default `127.0.0.1`), for example `0.0.0.0` in a container.
- Check: `python3 tests/test_public_host.py`.

## 0.4.0 — 2026-12-13

- **Agent-Native Plan / Recap (catalog launcher):** register folders with `plan.mdx`; auto kind `plan`/`recap`; hub badge + **Open** starts `plan local serve` and opens the Plan viewer URL.
- Launcher page at the dochub doc URL; `POST /api/plan/open`; CLI `dochub plan open`. Bridges tracked under `~/.local/share/dochub/bridges/`; `dochub down` stops them.
- Env `DOCHUB_AGENT_NATIVE_CMD` overrides the `npx @agent-native/core@latest` prefix.

## 0.3.0 — 2026-12-11

- Remove pause/play from the hub. Model is **Active (live)** vs **Archived** only.
- Active actions: Open, Copy path, Archive. Archived: Restore, Copy path, Delete forever.
- Old `paused` registry entries migrate to live on load. CLI `pause`/`resume` alias archive/restore.

## 0.2.1 — 2026-12-11

- Fix hub icon actions: pause / archive / copy / restore were swallowed by row-expand click handling (Open still worked as a link).

## 0.2.0 — 2026-12-11

- Hub **Active** / **Archived** tabs.
- Active trash is now **Archive** (recoverable soft-remove); URL returns “Archived”.
- Archived tab: **Restore** (back to prior live/paused) and **Delete forever** (registry + `files/` copy only).
- CLI: `dochub archive`, `dochub restore`; `dochub rm --delete-files` unchanged for hard delete.

## 0.1.9 — 2026-12-11

- Org and workspace folders get **Pause all** / **Resume all** (API already supported the scope).
- Hub theme picker: zinc, slate, ocean, light (saved in `localStorage`).

## 0.1.8 — 2026-12-10

- Click anywhere on a doc row (except title link and icon actions) to expand or collapse details.

## 0.1.7 — 2026-12-10

- Hub toolbar: **Expand all** / **Collapse all** for org and workspace folders.

## 0.1.6 — 2026-12-10

- Hub is an **org → workspace → doc** file tree again (collapsible folders).
- Lean toolbar: text filter, live/paused filter, sort by title / slug / updated / status.
- Counts on folders update with the filter; empty filter state is explicit.
- Doc rows stay lean Lucide actions; expand for path and meta.

## 0.1.5 — 2026-12-10

- Hub actions use inline **Lucide** SVGs (same family as ShadCN).
- Lean ShadCN-inspired dark table: zinc tokens, ghost icon buttons, quiet badges.
- Still expandable rows; details stay collapsed by default.

## 0.1.4 — 2026-12-10

- Hub is a lean expandable table: status, title, scope, icon actions on every row.
- Expand a row for summary, path, id, kind, updated, and CLI copy helpers.
- Icon actions: open, pause/resume, copy path, remove — no second “fat card” section.

## 0.1.3 — 2026-12-10

- Hub no longer uses a Contents list without actions. Docs are one actionable list from the top.
- Primary actions (Open / Pause|Resume / Copy path) sit on each card header.
- Compact workspace jump chips replace the old nested TOC.

## 0.1.2 — 2026-12-10

- Hub cards show labeled metadata: `id`, `path`, `kind`/`status`, `updated`.
- Hub **Copy path** button for the registered filesystem path.
- Mounted HTML/MD pages get a bottom **dochub** bar with registry path, served file, id, and copy.
- Meta bar is collapsible to a bottom-left **dochub** chip (preference kept in `localStorage`; default collapsed).
- Markdown viewer header also lists path / file / id.
- Folder listings show the absolute folder path.
- `?bare=1` skips the on-page metadata bar.
- Agent rule/skill: always hand the user Open + Hub + Path.

## 0.1.1 — 2026-12-08

- Light hub UI polish: IBM Plex, masthead with port + doc counts, card layout, clearer empty state.
- Matching markdown viewer chrome.
- README screenshots (`docs/screenshots/`).

## 0.1.0 — 2026-12-08

- First packaged release as a standalone tool (not SaaS).
- Fixed localhost hub on `127.0.0.1:8747` with durable registry.
- CLI: `up`, `down`, `add`, `pause`, `resume`, `rm`, `status`, `open`, `version`.
- Hub UI: TOC, LIVE/PAUSED badges, Open / Pause|Resume / Remove / Copy cmd.
- Markdown viewer (vendored `marked.js`) with `?raw=1` for plain text.
- systemd user unit for autostart.
- Agent rule + skill templates (Claude / Cursor / Codex / any harness).
- Terminal-agnostic: Herder, tmux, Zellij, Ghostty, Rex, or a plain shell.
