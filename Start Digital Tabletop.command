#!/bin/zsh
set -eu
cd -- "${0:A:h}"
export PORT="${PORT:-3131}"
node_bin="$(command -v node || true)"
if [[ -z "$node_bin" ]]; then
  for candidate in /opt/homebrew/bin/node /usr/local/bin/node; do
    if [[ -x "$candidate" ]]; then
      node_bin="$candidate"
      break
    fi
  done
fi
if [[ -z "$node_bin" ]]; then
  print -u2 'Node.js is required to start Digital Tabletop.'
  exit 1
fi
if [[ ! -d node_modules/socket.io ]]; then
  print -u2 'Run npm ci in the Digital Tabletop folder to install dependencies.'
  exit 1
fi
DIGITAL_TABLETOP_OPEN=1 exec "$node_bin" server/server.js
