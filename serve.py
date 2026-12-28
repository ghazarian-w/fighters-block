#!/usr/bin/env python3
"""Fighter's Block dev server.

A tiny static file server with no-cache headers, so edits show up on a
plain browser refresh while you work (no Ctrl+Shift+R needed).

Usage:  python3 serve.py [port]     (default 8000, binds 0.0.0.0)
"""

import functools
import http.server
import math
import os
import re
import sys
import urllib.parse


def exp_for_level(level):
    """Mirror of expForLevel() in js/text.js."""
    if level <= 1:
        return 0
    t = 37 * (level - 1) + 11
    return max(0, math.ceil((t * t - 633) / 128))


def hero_ids(root):
    """Hero ids from js/data.js (dev-only convenience; keep the regex in sync
    with the `{ id: "...", track: ... }` entry shape if heroes are added)."""
    try:
        with open(os.path.join(root, "js", "data.js"), encoding="utf-8") as f:
            return re.findall(r'\{ id: "([a-z0-9-]+)", track:', f.read())
    except OSError:
        return []


def seed_script(root):
    """Script that seeds a maxed-out save (every hero level 30, all monsters
    unlocked) into localStorage before the app boots. Test instance only:
    the Docker image serves these files with nginx, never via serve.py."""
    exp = exp_for_level(30)
    ids = ",".join('"%s"' % h for h in hero_ids(root))
    return (
        "<script>try{"
        "var F={};[%s].forEach(function(id){F[id]={exp:%d};});"
        "var prev={};try{prev=JSON.parse(localStorage.getItem('fightersblock.v1')||'{}');}catch(e){}"
        "localStorage.setItem('fightersblock.v1',JSON.stringify({version:1,wins:99,fighters:F,"
        "settings:prev.settings||{},session:null,text:''}));"
        "}catch(e){}</script>" % (ids, exp)
    )


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

    def do_GET(self):
        path = urllib.parse.urlparse(self.path).path
        if path in ("", "/"):
            path = "/index.html"
        if path.endswith(".html"):
            root = os.path.abspath(self.directory)
            full = os.path.normpath(os.path.join(root, path.lstrip("/")))
            if full.startswith(root) and os.path.isfile(full):
                with open(full, "rb") as f:
                    body = f.read()
                marker = b"<head>"
                if marker in body:
                    body = body.replace(marker, marker + seed_script(root).encode("utf-8"), 1)
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
                return
        super().do_GET()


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
