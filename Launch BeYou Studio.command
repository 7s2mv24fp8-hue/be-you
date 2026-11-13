#!/bin/bash
DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" >/dev/null 2>&1 && pwd )"
cd "$DIR"

echo "=========================================================="
echo " Starting BeYou Studio — Standalone Audio & AI DAW"
echo "=========================================================="

# Check if server is already running on port 8000
SERVER_PID=""
if ! curl -s http://localhost:8000/ >/dev/null 2>&1; then
    echo "Starting local production server..."
    python3 server.py &
    SERVER_PID=$!
    sleep 1.2
fi

# Open in standalone app window (no address bar or tabs)
if [ -d "/Applications/Google Chrome.app" ]; then
    echo "Launching standalone studio application..."
    open -na "Google Chrome" --args --app="http://localhost:8000"
else
    echo "Opening in default browser..."
    open "http://localhost:8000"
fi

echo ""
echo "=========================================================="
echo " DAW is running at: http://localhost:8000"
echo "=========================================================="
if [ -n "$SERVER_PID" ]; then
    echo "Press Ctrl+C to stop the local server when done."
    wait $SERVER_PID
fi

