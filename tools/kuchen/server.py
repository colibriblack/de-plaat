#!/usr/bin/python3 -I
"""Kleiner Helfer für die Backstube: liefert diesen Ordner aus und nimmt fertige Dateien entgegen.

Aufruf: /usr/bin/python3 -I tools/kuchen/server.py <Ausgabeordner> [Port]
Nur auf diesem Rechner erreichbar.
"""
import http.server
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(sys.argv[1])
PORT = int(sys.argv[2]) if len(sys.argv) > 2 else 8097


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=HERE, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_PUT(self):
        name = os.path.basename(self.path)
        if not re.fullmatch(r"[a-z0-9-]+\.(webp|png|bin|json)", name):
            self.send_error(400)
            return
        body = self.rfile.read(int(self.headers["Content-Length"]))
        with open(os.path.join(OUT, name), "wb") as file:
            file.write(body)
        self.send_response(204)
        self.end_headers()

    def log_message(self, *args):
        pass


os.makedirs(OUT, exist_ok=True)
http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
