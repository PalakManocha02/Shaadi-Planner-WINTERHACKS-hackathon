"""AWS Lambda entry point: API Gateway (HTTP API, payload v2) -> shaadi.api.handle.

The same `handle` runs the local dev server, so the cloud and the laptop behave
the same. Weddings live in DynamoDB; messages are read by Amazon Nova on
Bedrock with the phrasebook as fallback.
"""
from __future__ import annotations

import base64
import json
import logging
import os

from shaadi.agent import read_bedrock
from shaadi.api import handle
from shaadi.dynamo_store import DynamoStore
from shaadi.hall_agent import read_hall_photos

logging.getLogger().setLevel(logging.INFO)
MAX_BODY = 200_000
MAX_PHOTO_BODY = 5_500_000  # up to four resized hall photos; Lambda caps requests at 6 MB
STORE = DynamoStore(os.environ["WEDDINGS_TABLE"]) if os.environ.get("WEDDINGS_TABLE") else None


def _reply(status: int, payload: dict) -> dict:
    return {"statusCode": status, "headers": {"Content-Type": "application/json"},
            "body": json.dumps(payload)}


def handler(event: dict, context, store=None) -> dict:
    store = store or STORE
    http = event.get("requestContext", {}).get("http", {})
    method, path = http.get("method", "GET"), event.get("rawPath", "/")
    raw = event.get("body") or ""
    if event.get("isBase64Encoded") and raw:
        raw = base64.b64decode(raw).decode("utf-8", "replace")
    if len(raw) > (MAX_PHOTO_BODY if path.rstrip('/').endswith('/halls/read') else MAX_BODY):
        return _reply(413, {"error": "That file is too large."})
    body = None
    if raw:
        try:
            body = json.loads(raw)
        except json.JSONDecodeError:
            return _reply(400, {"error": "The request wasn't valid JSON."})
        if not isinstance(body, dict):
            return _reply(400, {"error": "The request wasn't valid JSON."})
    try:
        view = (event.get("headers") or {}).get("x-shaadi-view") or "planner"
        status, payload = handle(method, path, body, store, reader=read_bedrock,
                                 hall_reader=read_hall_photos, view=view)
    except Exception:  # noqa: BLE001 - never leak a stack trace to the browser
        logging.exception("Unhandled error for %s %s", method, path)
        return _reply(503, {"error": "Nothing was changed. Try again."})
    return _reply(status, payload)
