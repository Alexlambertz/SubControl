#!/usr/bin/env bash
# Gate runner for redesign work packages: docs/redesign/verify.sh WPn "/route1,/route2"
# Runs type check, lint on changed files, unit tests, e2e, detector, and the screenshot capture.
set -u
# Dedicated ports: never collide with (or accidentally test) another app on 8000/5173.
WP="${1:?usage: verify.sh WPn \"/routes,comma,separated\"}"; ROUTES="${2:-/}"
N="${WP//[^0-9]/}"; N="${N:-0}"
# Per-package ports so packages verifying in parallel never share a server or a database.
export E2E_BACKEND_PORT="${E2E_BACKEND_PORT:-$((8010 + N))}" E2E_FRONTEND_PORT="${E2E_FRONTEND_PORT:-$((5183 + N))}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; cd "$ROOT/frontend"
OUT="../.impeccable/review/$(echo "$WP" | tr 'A-Z' 'a-z')"; FAIL=0
step() { echo; echo "== $1"; }
step "1 tsc";        npx tsc -b || FAIL=1
# Modified + untracked TS/TSX under frontend/src, skipping files that no longer exist.
CHANGED=$(cd "$ROOT" && git ls-files -m -o --exclude-standard -- 'frontend/src/*.ts' 'frontend/src/*.tsx' | while read -r f; do [ -f "$f" ] && echo "${f#frontend/}"; done | sort -u)
step "2 eslint (changed files)"; [ -n "$CHANGED" ] && { npx eslint $CHANGED || FAIL=1; } || echo "no changed files"
step "3 vitest";     npx vitest run || FAIL=1
step "4 e2e";        npm run test:e2e --silent || FAIL=1
DET="$HOME/.claude/skills/impeccable/scripts/impeccable"
step "5 detector";   if [ -x "$DET" ] && [ -n "$CHANGED" ]; then (cd "$ROOT" && "$DET" detect --json $(echo "$CHANGED" | sed 's#^#frontend/#')) || FAIL=1; else echo "skipped"; fi
step "6 screenshots -> $OUT"; CAPTURE_DIR="$OUT" CAPTURE_ROUTES="$ROUTES" npx playwright test visual-capture >/dev/null 2>&1 && ls "$OUT" || { echo "capture failed"; FAIL=1; }
echo; [ $FAIL -eq 0 ] && echo "ALL GATES GREEN (now open the screenshots and answer the self-check)" || echo "GATES FAILED"; exit $FAIL
