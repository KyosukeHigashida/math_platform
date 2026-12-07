#!/usr/bin/env bash
# Run the same functional suites locally and in GitHub Actions.
set -eu
cd "$(dirname "${BASH_SOURCE[0]}")/.."

case "${1:-invariants}" in
  invariants)
    python3 tests/studio-api.py
    python3 tests/studio-restart.py
    node tests/studio-storage.mjs
    node tests/studio-model.mjs
    node tests/examples-model.mjs
    ;;
  browser)
    export TEST_URL="${TEST_URL:-http://127.0.0.1:3002/}"
    export NODE_PATH="$PWD/tests/studio-review/node_modules${NODE_PATH:+:$NODE_PATH}"
    export CHROMIUM_PATH="${CHROMIUM_PATH:-$(node -p 'require("playwright").chromium.executablePath()')}"
    status=0
    log=$(mktemp)
    trap 'rm -f "$log"' EXIT
    for suite in studio browser sets examples-browser; do
      if ! node "tests/$suite.cjs" >"$log" 2>&1; then
        status=1
        if [ "${GITHUB_ACTIONS:-}" = true ]; then
          SUITE="$suite" TEST_LOG="$log" node <<'NODE'
const text = require("node:fs").readFileSync(process.env.TEST_LOG, "utf8");
const escaped = text.slice(-3600).replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
console.log("::error title=" + process.env.SUITE + "::" + escaped);
NODE
        fi
      fi
      cat "$log"
    done
    exit "$status"
    ;;
  *)
    printf 'Usage: bash tests/run-functional.sh [invariants|browser]\n' >&2
    exit 2
    ;;
esac
