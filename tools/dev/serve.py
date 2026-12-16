#!/usr/bin/env python3
"""Local dev server for the game:

    python3 tools/dev/serve.py [port] [--open]

It always serves the repository this file is in, whatever directory it is started from, and
answers 404 for anything under .git. Files are never cached by the browser."""
import errno
import sys
import webbrowser
from http.client import HTTPConnection, HTTPException
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def send_head(self):
        # translate_path has already decoded %2e and collapsed ../, so this sees the real file.
        # Lower case because the default macOS volume would open .GIT as .git.
        parts = Path(self.translate_path(self.path)).relative_to(ROOT).parts
        if any(part.lower().startswith('.git') for part in parts):
            self.send_error(404, 'File not found')
            return None
        return super().send_head()

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, *args):
        pass


def game_is_running(address):
    """Only reuse a busy port if it serves this copy of the game."""
    connection = HTTPConnection(*address, timeout=2)
    try:
        expected = (ROOT / 'index.html').read_bytes()
        connection.request('GET', '/index.html')
        response = connection.getresponse()
        return response.status == 200 and response.read(len(expected) + 1) == expected
    except (OSError, HTTPException):
        return False
    finally:
        connection.close()


def main():
    port = next((int(arg) for arg in sys.argv[1:] if arg.isdigit()), 8123)
    launch = '--open' in sys.argv
    address = ('127.0.0.1', port)
    url = f'http://127.0.0.1:{port}/'
    try:
        server = ThreadingHTTPServer(address, Handler)
    except OSError as error:
        if not launch or error.errno != errno.EADDRINUSE:
            raise
        if not game_is_running(address):
            sys.exit(f'Port {port} is in use by another app. Close it or run tools/dev/serve.py with a different port.')
        webbrowser.open(url)
        return
    with server:
        print(f'Kerbstone GP is running at {url}  Press Ctrl+C to stop.', flush=True)
        if launch:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    main()
