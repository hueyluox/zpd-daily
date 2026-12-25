#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

python3 build.py

if ! git diff --quiet || ! git diff --cached --quiet || [ -n "$(git ls-files --others --exclude-standard)" ]; then
  MSG="${1:-update: publish daily episode}"
  git add -A
  git commit -m "$MSG"
  git push origin main
  echo "已推送至 GitHub Pages，约 30–60 秒后生效。"
else
  echo "内容无变化，跳过推送。"
fi
