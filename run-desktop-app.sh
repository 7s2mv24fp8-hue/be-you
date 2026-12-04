#!/bin/bash
set -e
DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" >/dev/null 2>&1 && pwd )"
cd "$DIR"

# Ensure parent Electron shells don't run our binary in plain Node mode
unset ELECTRON_RUN_AS_NODE

exec ./node_modules/.bin/electron . "$@"
