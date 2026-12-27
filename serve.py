#!/usr/bin/env python3
"""Fighter's Block dev server.

A tiny static file server with no-cache headers, so edits show up on a
plain browser refresh while you work (no Ctrl+Shift+R needed).

Usage:  python3 serve.py [port]     (default 8000, binds 0.0.0.0)
"""

import functools
import http.server
import os
import sys


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    root = os.path.dirname(os.path.abspath(__file__))
    handler = functools.partial(NoCacheHandler, directory=root)
    server = http.server.ThreadingHTTPServer(("0.0.0.0", port), handler)
    print(f"Fighter's Block dev server (no-cache) on http://0.0.0.0:{port} — serving {root}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
