# Changelog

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
