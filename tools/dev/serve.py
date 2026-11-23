#!/usr/bin/env python3
"""Local dev server for the game. Run from the repository root:

    python3 tools/dev/serve.py [port]

Files are never cached by the browser."""
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ports = [a for a in sys.argv[1:] if a.isdigit()]


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, *args):
        pass


ThreadingHTTPServer(('127.0.0.1', int(ports[0]) if ports else 8123), Handler).serve_forever()
