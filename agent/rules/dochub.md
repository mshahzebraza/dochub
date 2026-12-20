# Serve local HTML/Markdown through dochub (port 8747)

When you create a local HTML page, review, report, mockup, or simulator for the user to open
in a browser, register it with **dochub**. Do **not** run `python3 -m http.server` or invent
another port.

This works with any terminal setup (Herder, tmux, Zellij, Ghostty, Rex, or a plain shell).
dochub is a machine-local hub, not tied to one multiplexer.

```bash
dochub up
dochub add --org <org> --workspace <workspace> --slug <slug> \
  --path <absolute-folder-or-file> \
  --title "<short title>" \
  --summary "<one-line summary>" \
  --mount
```

Hand the user **all three** (URL alone is not enough — they need the filesystem path):

```text
Open: http://127.0.0.1:8747/d/<org>/<workspace>/<slug>/
Hub:  http://127.0.0.1:8747/
Path: <absolute-folder-or-file>
```

The hub UI and each mounted page also show `id`, `path`, `file`, `kind`, and `updated`.
Use **Copy path** on the hub card, or the bar at the bottom of a live doc.
Add `?bare=1` to hide the on-page bar when needed.

## Rules

- Put files in a durable folder (`<repo>/.artifacts/<slug>/` or
  `~/.local/share/dochub/files/<org>/<workspace>/<slug>/`), not a wiped session temp dir.
- Prefer a directory with `index.html` as `--path`. Make pages self-contained (relative assets).
- **Agent-Native plans/recaps:** register the MDX folder containing `plan.mdx` (`dochub add` auto-sets kind `plan` or `recap`). Hub **Open** starts `plan local serve` and opens the Plan viewer. CLI: `dochub plan open --org … --workspace … --slug …`. Still run `plan local check` when authoring.
- **Dark mode by default.** HTML (and styled Markdown-rendered) pages served through dochub
  must ship in dark mode: dark page background, light text, `color-scheme: dark` on `:root`
  or `html`. Do not ship light-mode-first docs. Add a light toggle only if the user asks.
  This owner preference overrides the general “avoid defaulting to dark mode” frontend bias
  for dochub artifacts. Added 2026-12-11.
- Active vs Archived only (no pause/play): `dochub archive …` / `dochub restore …`.
- `dochub rm …` permanently drops the registry entry; add `--delete-files` only for copies under `~/.local/share/dochub/files/`.
- `dochub status --json` lists entries (includes `path`).
