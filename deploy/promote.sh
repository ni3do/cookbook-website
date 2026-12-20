#!/usr/bin/env bash
# Pin the freshly built image digest in deploy/kustomization.yaml on main.
# Argo CD (app `cookbook` in ni3do/k-lab) syncs that directory to Jarvis.
set -euo pipefail

revision=${1:?Usage: promote.sh <revision> <image digest>}
digest=${2:?Usage: promote.sh <revision> <image digest>}
[[ $revision =~ ^[0-9a-f]{40}$ && $digest =~ ^sha256:[0-9a-f]{64}$ ]]

manifest=deploy/kustomization.yaml
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'

# Merges can advance main while an image builds. Retry on the new tip and never
# replace a release that already comes from a newer build.
for attempt in 1 2 3 4; do
  git fetch origin main
  git checkout --detach origin/main
  current=$(sed -n 's/^# Source revision: //p' "$manifest")
  [[ $current =~ ^[0-9a-f]{40}$ ]]
  if ! git merge-base --is-ancestor "$revision" origin/main; then
    echo "The build revision is no longer on main."
    exit 1
  fi
  if ! git merge-base --is-ancestor "$current" "$revision"; then
    echo "A newer release is already recorded."
    exit 0
  fi

  python3 - "$manifest" "$revision" "$digest" <<'PYCODE'
import re
import sys
from pathlib import Path

path, revision, digest = sys.argv[1:]
manifest = Path(path)
contents, revisions = re.subn(r"^# Source revision: [0-9a-f]{40}$", f"# Source revision: {revision}", manifest.read_text(), flags=re.M)
contents, digests = re.subn(r"^    digest: sha256:[0-9a-f]{64}$", f"    digest: {digest}", contents, flags=re.M)
if revisions != 1 or digests != 1:
    raise SystemExit("Expected one source revision and one pinned digest")
manifest.write_text(contents)
PYCODE

  if git diff --quiet -- "$manifest"; then
    echo "The image is already pinned."
    exit 0
  fi
  git add -- "$manifest"
  git commit -m "deploy: cookbook ${revision:0:7}"
  if git push origin HEAD:refs/heads/main; then
    exit 0
  fi
  if [[ $attempt != 4 ]]; then
    sleep "$attempt"
  fi
done

echo "Could not publish the release to main." >&2
exit 1
