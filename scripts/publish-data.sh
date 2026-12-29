#!/usr/bin/env bash
# Replaces the "data" branch with one commit, so the repository does not grow with every scan.
set -euo pipefail

export GIT_AUTHOR_NAME='github-actions[bot]'
export GIT_AUTHOR_EMAIL='41898282+github-actions[bot]@users.noreply.github.com'
export GIT_COMMITTER_NAME="$GIT_AUTHOR_NAME"
export GIT_COMMITTER_EMAIL="$GIT_AUTHOR_EMAIL"

events=$(git hash-object -w "$DATA_DIR/events.json")
state=$(git hash-object -w "$DATA_DIR/state.json")
# Vercel reads its settings from the pushed branch, so this branch must opt out of deployments itself.
vercel=$(printf '{ "git": { "deploymentEnabled": false } }\n' | git hash-object -w --stdin)
tree=$(printf '100644 blob %s\tevents.json\n100644 blob %s\tstate.json\n100644 blob %s\tvercel.json\n' \
  "$events" "$state" "$vercel" | git mktree)
commit=$(git commit-tree "$tree" -m 'data: update')
git push --quiet --force origin "$commit:refs/heads/data"
