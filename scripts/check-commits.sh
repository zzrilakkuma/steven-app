#!/usr/bin/env bash
# 每個 commit 都要自己過型別檢查：npm run check:commits（預設跟 origin/main 比）
# main 用 rebase 合併，migration 還會單獨先推一個 commit，所以中間任何一個 commit 都可能被部署。
set -euo pipefail

base="${1:-origin/main}"
tip="${2:-HEAD}"
root="$(git rev-parse --show-toplevel)"
commits="$(git rev-list --reverse "$base..$tip")"
[ -n "$commits" ] || { echo "check:commits：$base 之後沒有新的 commit"; exit 0; }

tmp="$(mktemp -d)"
trap 'git -C "$root" worktree remove --force "$tmp/tree" >/dev/null 2>&1 || true; rm -rf "$tmp"' EXIT

for sha in $commits; do
  title="$(git log -1 --format='%h %s' "$sha")"
  git -C "$root" worktree remove --force "$tmp/tree" >/dev/null 2>&1 || true
  git -C "$root" worktree add --detach --quiet "$tmp/tree" "$sha"
  ln -s "$root/node_modules" "$tmp/tree/node_modules"
  if ! (cd "$tmp/tree" && npx next typegen >/dev/null 2>&1 && npx tsc --noEmit); then
    echo
    echo "✗ $title"
    echo "  這個 commit 單獨拿出來過不了型別檢查（上面是 tsc 的錯誤）。"
    echo "  通常是 git add 漏了檔案：把它用到的改動併進這個 commit，"
    echo "  再跑一次 npm run check:commits，全部過了才開 PR。"
    exit 1
  fi
  echo "✓ $title"
done
