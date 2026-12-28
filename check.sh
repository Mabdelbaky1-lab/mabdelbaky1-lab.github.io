#!/bin/bash
# Builds the page and checks it, in less than a minute. Ends with 1 when something is wrong.
# It needs Python 3.9 or newer, Node 22 or newer and Google Chrome. NODE and CHROME can hold their places.
set -eu
cd "$(dirname "$0")"
node="${NODE:-$(command -v node || ls "$HOME"/.*/node/bin/node "$HOME"/.nvm/versions/node/*/bin/node /opt/homebrew/bin/node 2>/dev/null | tail -1)}"
[ -n "$node" ] || { echo "Node was not found. Put its place into NODE."; exit 1; }
/usr/bin/python3 -I build.py
/usr/bin/python3 -I tools/check.py
"$node" tools/check.mjs
