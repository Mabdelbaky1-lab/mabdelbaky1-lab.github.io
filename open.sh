#!/bin/bash
# Builds the page and shows it in the browser of this computer, from this computer only. Ctrl+C ends it.
set -eu
cd "$(dirname "$0")"
port="${1:-8026}"
/usr/bin/python3 -I build.py
echo "English: http://127.0.0.1:$port/    Arabic: http://127.0.0.1:$port/ar/    End: Ctrl+C"
(sleep 1; open "http://127.0.0.1:$port/" 2>/dev/null || true) &
exec /usr/bin/python3 -I -m http.server "$port" --bind 127.0.0.1 --directory site
