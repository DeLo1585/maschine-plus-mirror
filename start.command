#!/bin/sh
# Start M+ Mirror on macOS by double-clicking this file in Finder.
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js not found – please install it from https://nodejs.org (LTS) and start this file again."
  read -r _
  exit 1
fi
node server.mjs
status=$?
[ $status -ne 0 ] && { echo; echo "Press Enter to close."; read -r _; }
exit $status
