#!/bin/bash
# Renders the briefing's shots (tools/blender/briefing.py), each as long as its narration line plus 0.8 s, OUTSIDE the
# scene's folder (writing frames inside it reloaded the preview over and over). Then: python3 tools/briefing.py en
cd "$(dirname "$0")/.."
B=${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}
OUT=${HELIOVORA_RENDER:-$HOME/-Decentraland/.heliovora-render}/briefing/frames
LANG_=${1:-en}
mkdir -p "$OUT"
python3 - "$LANG_" <<'PY' > "$OUT/../shots.txt"
import json, sys
spec = json.load(open(f'art-src/briefing/{sys.argv[1]}.json')); L = json.load(open(f'art-src/briefing/{sys.argv[1]}/lengths.json'))
for line, l in zip(spec['lines'], L):
    if line['shot'] != 'controls': print(line['shot'], round((l + 0.8) * 24))
PY
while read shot frames; do
  rm -rf "${OUT:?}/${shot:?}"
  echo "rendering $shot ($frames frames) $(date +%T)"
  "$B" -b --factory-startup --python tools/blender/briefing.py -- "$shot" "$frames" "$OUT/$shot" > "$OUT/../$shot.log" 2>&1 || echo "FAILED $shot (see $OUT/../$shot.log)"
done < "$OUT/../shots.txt"
echo "all done $(date +%T)"
