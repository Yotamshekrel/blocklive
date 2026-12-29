#!/usr/bin/env bash
# Copies events.json and state.json from the "data" branch to $DATA_DIR.
set -euo pipefail

mkdir -p "$DATA_DIR"
# Exit code 2 means the branch does not exist yet, which is fine on the first run.
# Any other failure stops here, so good data is never replaced by accident.
code=0
git ls-remote --exit-code --heads origin data > /dev/null || code=$?
if [ "$code" -eq 2 ]; then
  echo "No data branch yet, starting fresh"
  exit 0
fi
if [ "$code" -ne 0 ]; then exit "$code"; fi

git fetch --quiet --depth=1 origin data
git show FETCH_HEAD:events.json > "$DATA_DIR/events.json"
git show FETCH_HEAD:state.json > "$DATA_DIR/state.json"
