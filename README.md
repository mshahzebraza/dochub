# dochub

**One localhost hub for local HTML and Markdown artifacts.**  
Fixed port. Durable registry. Archive without losing entries. Agents stop inventing random ports.

```text
http://127.0.0.1:8747/
```

Not a SaaS. Not a process/agent monitor. A personal CLI + daemon you run on your machine — useful whether you work in **Herder, tmux, Zellij, Ghostty splits, Rex, or a plain terminal**.

### Screenshots

<p align="center">
  <img src="docs/screenshots/hub.png" alt="dochub hub with Active and Archived tabs" width="820" />
</p>

<p align="center">
  <img src="docs/screenshots/workspace.png" alt="Workspace view with Archive Restore Delete actions" width="820" />
</p>

<p align="center">
  <img src="docs/screenshots/markdown-viewer.png" alt="Markdown viewer rendering a local .md document" width="820" />
</p>

## Why

AI coding sessions keep spawning `python3 -m http.server 87xx` for every review page. You forget which pane owns which port. Switching projects kills the wrong server or leaves orphans.

dochub keeps one hub. Archive hides a card from Active; restore brings it back at the **same URL**.

## Install

```bash
git clone https://github.com/mshahzebraza/dochub.git ~/src/dochub
cd ~/src/dochub
./install.sh
dochub up
# open http://127.0.0.1:8747/
```

`install.sh` puts `dochub` on `~/.local/bin`, installs `marked.js`, and optionally enables a systemd user unit.

## Agent setup (friends / other harnesses)

Install the rule or skill so agents use the hub:

| Harness | What to install |
|---|---|
| Claude Code / Desktop Code | Copy `agent/rules/dochub.md` into `~/.claude/rules/` (or `~/.agents/rules/` and link) |
| Cursor | Add `agent/SKILL.md` under skills, or paste the rule into global rules |
| Codex / others | Point global instructions at `agent/rules/dochub.md` |

Agents should run:

```bash
dochub up
dochub add --org <org> --workspace <ws> --slug <slug> \
  --path <absolute-dir-or-file> --title "…" --summary "…" --mount
```

Then hand you `http://127.0.0.1:8747/d/<org>/<ws>/<slug>/`.

## CLI

```bash
dochub version
dochub up | down | open
dochub add --org O --workspace W --slug S --path PATH [--title T] [--summary S] [--mount]
dochub archive [--org O] [--workspace W] [--slug S] | --all
dochub restore […]
dochub rm --org O --workspace W --slug S | --all [--delete-files]
dochub status [--json]
```

`pause` / `resume` remain as deprecated aliases for archive / restore.

Archive hides the card (recoverable). Remove drops the registry entry. `--delete-files` only deletes under `~/.local/share/dochub/files/`.

## Hub UI

- Tabs: **Active** (live) and **Archived**
- Active row: Open, Copy path, Archive
- Archived row: Restore, Copy path, Delete forever
- Markdown renders in-browser; `?raw=1` for plain text

## Comments

Select text on a served HTML or Markdown page and press **Comment** (or `c`). The text is
highlighted and its comment sits beside it. On pages with no free margin, a numbered pin marks the
text instead; click the pin or the text to read the comment. The **dochub** chip opens a side sheet
with the page's comments and file details. If the text changes later, the comment moves under the
nearest heading that still exists.

```bash
dochub comments list [--org O] [--workspace W] [--slug S] [--all] [--json]
dochub comments resolve ID… [--undo]
```

Shortcuts: `c` comment, `]` / `[` next / previous, `r` resolve the picked comment, `\` side sheet,
`?` list. Ctrl+Alt with the same key always works. Single keys start off on pages whose own scripts
listen for keys; the side sheet has a switch per doc.

Comments live in `~/.local/share/dochub/comments/<org>/<workspace>/<slug>.json`; your documents are
never edited. `dochub rm` keeps them. Anchor check: `node tests/comments-anchor.test.js`.

## What it does not do

- Track agents, panes, or project dev servers
- Sync across machines
- Bind outside localhost
- Replace Agent-Native Plan’s own local bridge

## Source vs build

There is **no build step**. `bin/dochub` is the program (Python 3). Edit source, restart the daemon (`systemctl --user restart dochub` or `dochub down && dochub up`).

## License

MIT — see [LICENSE](LICENSE).
