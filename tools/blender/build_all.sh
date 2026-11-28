#!/usr/bin/env bash
# Runs the Blender model scripts headlessly. Usage: npm run models [-- shard.py muck.py]
set -euo pipefail
cd "$(dirname "$0")"
BLENDER="${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}"
SCRIPTS=("$@")
if [[ ${#SCRIPTS[@]} -eq 0 ]]; then
  SCRIPTS=(star.py fighter.py hangar.py)
fi
for script in "${SCRIPTS[@]}"; do
  echo "== $script"
  "$BLENDER" -b --factory-startup --python-exit-code 1 --python "$script"
done
