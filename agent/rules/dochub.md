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

Hand the user:

```text
Open: http://127.0.0.1:8747/d/<org>/<workspace>/<slug>/
Hub:  http://127.0.0.1:8747/
```

## Rules

- Put files in a durable folder (`<repo>/.artifacts/<slug>/` or
  `~/.local/share/dochub/files/<org>/<workspace>/<slug>/`), not a wiped session temp dir.
- Prefer a directory with `index.html` as `--path`. Make pages self-contained (relative assets).
- Pause keeps the registry: `dochub pause --workspace <ws>` / `dochub resume --workspace <ws>`.
- `dochub rm …` removes a registry entry; `dochub status --json` lists what is live.
