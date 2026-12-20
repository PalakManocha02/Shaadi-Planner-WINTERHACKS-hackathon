"""Local dev server for the API (no AWS needed).

    ../.venv/bin/python server.py        # http://localhost:8000/api/weddings
"""
from __future__ import annotations

import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from shaadi.api import MemoryStore, handle
from shaadi.messages import read_local

# Bedrock (Strands + Amazon Nova) by default, with the phrasebook as its fallback.
# SHAADI_READER=phrasebook runs fully offline.
if os.environ.get("SHAADI_READER", "bedrock") == "phrasebook":
    READER = read_local
else:
    from shaadi.agent import read_bedrock as READER
from shaadi.hall_agent import read_hall_photos

STORE = MemoryStore()
MAX_BODY = 200_000
MAX_PHOTO_BODY = 6_000_000  # up to four resized hall photos


class Handler(BaseHTTPRequestHandler):
    def _send(self, status: int, payload: dict):
        data = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(data)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Shaadi-View")
        self.end_headers()

    def _route(self, method: str):
        length = int(self.headers.get("Content-Length") or 0)
        path = self.path.split("?")[0]
        if length > (MAX_PHOTO_BODY if path.rstrip('/').endswith('/halls/read') else MAX_BODY):
            return self._send(413, {"error": "That file is too large."})
        body = None
        if length:
            try:
                body = json.loads(self.rfile.read(length))
            except json.JSONDecodeError:
                return self._send(400, {"error": "The request wasn't valid JSON."})
        status, payload = handle(method, self.path.split("?")[0], body, STORE, reader=READER,
                                 hall_reader=read_hall_photos, view=self.headers.get("X-Shaadi-View") or "planner")
        self._send(status, payload)

    def do_GET(self):
        self._route("GET")

    def do_POST(self):
        self._route("POST")


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 8000))
    print(f"Shaadi Planner API on http://localhost:{port}/api/weddings")
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
