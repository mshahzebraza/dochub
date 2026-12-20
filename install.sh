#!/usr/bin/env bash
# Install dochub for the current user (no root required).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
BIN_DIR="${HOME}/.local/bin"
LIB_DIR="${HOME}/.local/lib/dochub"
UNIT_DIR="${HOME}/.config/systemd/user"
DATA_DIR="${HOME}/.local/share/dochub"

mkdir -p "$BIN_DIR" "$LIB_DIR" "$UNIT_DIR" "$DATA_DIR/files" "$DATA_DIR/static"

install -m 0755 "$ROOT/bin/dochub" "$BIN_DIR/dochub"
install -m 0644 "$ROOT/lib/marked.min.js" "$LIB_DIR/marked.min.js"
install -m 0644 "$ROOT/lib/comments.js" "$LIB_DIR/comments.js"
install -m 0644 "$ROOT/lib/marked.min.js" "$DATA_DIR/static/marked.min.js"
install -m 0644 "$ROOT/lib/comments.js" "$DATA_DIR/static/comments.js"
install -m 0644 "$ROOT/systemd/dochub.service" "$UNIT_DIR/dochub.service"

# Optional agent rule into ~/.agents/rules when that tree exists
if [[ -d "${HOME}/.agents/rules" ]]; then
  install -m 0644 "$ROOT/agent/rules/dochub.md" "${HOME}/.agents/rules/dochub.md"
  if [[ -d "${HOME}/.claude/rules" ]]; then
    ln -sfn ../../.agents/rules/dochub.md "${HOME}/.claude/rules/dochub.md"
  fi
  echo "Installed agent rule → ~/.agents/rules/dochub.md"
fi

if command -v systemctl >/dev/null 2>&1 && systemctl --user status >/dev/null 2>&1; then
  systemctl --user daemon-reload
  systemctl --user enable --now dochub.service
  echo "Enabled systemd user unit dochub.service"
else
  echo "systemd user session not available; run: dochub up"
fi

if ! command -v dochub >/dev/null 2>&1; then
  echo "Note: add ~/.local/bin to PATH if dochub is not found"
fi

echo "dochub $(dochub version 2>/dev/null || echo installed)"
echo "Hub: http://127.0.0.1:8747/"
