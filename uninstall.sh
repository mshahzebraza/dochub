#!/usr/bin/env bash
set -euo pipefail

if command -v systemctl >/dev/null 2>&1; then
  systemctl --user disable --now dochub.service 2>/dev/null || true
fi

rm -f "${HOME}/.local/bin/dochub"
rm -f "${HOME}/.local/lib/dochub/marked.min.js"
rm -f "${HOME}/.local/lib/dochub/comments.js"
rm -f "${HOME}/.config/systemd/user/dochub.service"
rm -f "${HOME}/.agents/rules/dochub.md"
rm -f "${HOME}/.claude/rules/dochub.md"

echo "Removed dochub binaries and unit."
echo "Registry left at ~/.local/share/dochub/ (delete manually if you want)."
