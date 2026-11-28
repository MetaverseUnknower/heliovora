#!/usr/bin/env bash
# The local preview with a multiplayer server that comes back when it dies.
# sdk-commands' own server exits for good on a scene reload ("already served by another local server"), which leaves
# the hangar empty and the pads dead. Here the preview runs with --no-server and this loop keeps the server alive.
set -u
PORT="${PORT:-8002}"
cd "$(dirname "$0")/.."
# the server version the installed SDK expects
SERVER_PKG="@dcl-regenesislabs/bevy-headless-server@$(grep -o "BEVY_VERSION = '[^']*'" node_modules/@dcl/sdk-commands/dist/commands/start/multiplayer-server.js | cut -d"'" -f2)"

npx sdk-commands start --port "$PORT" --no-client --no-server &
PREVIEW=$!
trap 'kill $PREVIEW 2>/dev/null; pkill -f bevy-headless-server; exit 0' INT TERM EXIT

until curl -s -o /dev/null "http://localhost:$PORT/about"; do sleep 1; done
while kill -0 $PREVIEW 2>/dev/null; do
  echo "[preview.sh] starting the multiplayer server"
  RUST_LOG='warn,scene_runner::renderer_context=info' npx --yes "$SERVER_PKG" --realm="http://localhost:$PORT" --position=0,0 2>&1 \
    | sed -u 's/^/[Server] /'
  echo "[preview.sh] the multiplayer server stopped; restarting in 2 s"
  sleep 2
done
