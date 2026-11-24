#!/bin/bash
set -e
DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" >/dev/null 2>&1 && pwd )"
cd "$DIR"

# Prevent parent Node/IDE shells from forcing Electron into plain Node mode
unset ELECTRON_RUN_AS_NODE

echo "=========================================================="
echo " Launching BeYou Studio - Standalone Desktop Edition"
echo " (Pro Audio Low-Latency Core Engine with Native Dialogs)"
echo "=========================================================="

exec ./node_modules/.bin/electron . "$@"

