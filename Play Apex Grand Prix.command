#!/bin/sh
set -e
cd "$(dirname "$0")"
exec python3 tools/dev/serve.py 8756 --open
