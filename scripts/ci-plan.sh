#!/usr/bin/env bash
# Decides how much of the test suite a CI run needs, to keep GitHub Actions minutes down (the repository
# is private, so every minute counts against the monthly allowance and then costs money).
# Writes two lines to $GITHUB_OUTPUT:
#   run=true|false           false only for a nightly run when nothing reached main in the last day
#   browsers=none|site|chromium|all
#     none      draft pull requests, and pull requests that touch no app or site files
#     site      pull requests that change the marketing site (site/) but not the app
#     chromium  pull requests that change the app: every browser test in Chrome, desktop and phone
#     all       nightly, merge queue and manual runs: Chrome plus Safari (WebKit), Firefox and 1920 wide
# Needs GH_TOKEN, GITHUB_REPOSITORY, EVENT, and for pull requests PR_NUMBER and PR_DRAFT.
set -euo pipefail

# Files that can change what the browser tests see. A pull request touching any of them runs them all.
APP_FILES='^(src/|e2e/|public/|index\.html$|package(-lock)?\.json$|playwright\.config\.ts$|vite\.config\.ts$|tsconfig\.json$|\.github/workflows/ci\.yml$|scripts/ci-plan\.sh$)'

run=true
browsers=none

case "$EVENT" in
  pull_request)
    if [ "$PR_DRAFT" = "true" ]; then
      echo "Draft pull request: quick checks only. Browser tests run once it is marked ready for review."
    else
      files=""
      page=1
      while :; do
        batch=$(gh api "repos/$GITHUB_REPOSITORY/pulls/$PR_NUMBER/files?per_page=100&page=$page" --jq '.[].filename')
        [ -z "$batch" ] && break
        files+="$batch"$'\n'
        page=$((page + 1))
      done
      if grep -qE "$APP_FILES" <<< "$files"; then
        browsers=chromium
      elif grep -q '^site/' <<< "$files"; then
        browsers=site
      fi
      echo "Pull request changes $(grep -c . <<< "$files") files: browser tests = $browsers."
    fi
    ;;
  schedule)
    # Nightly: the full suite in every browser, but only if something reached main since the last night.
    age=$(($(date +%s) - $(git log -1 --format=%ct)))
    if [ "$age" -gt $((26 * 3600)) ]; then
      run=false
      echo "Nothing reached main in the last day: skipping the nightly run."
    else
      browsers=all
    fi
    ;;
  *)
    browsers=all
    ;;
esac

echo "run=$run" >> "$GITHUB_OUTPUT"
echo "browsers=$browsers" >> "$GITHUB_OUTPUT"
