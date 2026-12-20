#!/bin/sh
# Start M+ Mirror (macOS / Linux)
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null 2>&1 || { echo "Node.js not found – please install it (https://nodejs.org)."; exit 1; }
exec node server.mjs
