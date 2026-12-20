"""DynamoDB storage for weddings and previews, for the API running on Lambda.

Same behaviour as `api.MemoryStore`:
* `put` refuses to overwrite a newer or equal plan version (StalePlan, HTTP 409);
  the check is a DynamoDB condition, so two Lambdas can't race past it.
* previews last 30 minutes, and applying one needs the plan it was made from.

Weddings are deleted 7 days after they were created (the table's TTL reads
`expires_at`). TTL deletion can lag, so expiry is also checked on read.
Each record is gzipped JSON, to stay well under DynamoDB's 400 KB item limit.
"""
from __future__ import annotations

import gzip
import json
import secrets
import time

from .api import public_view, wedding_from_dict, wedding_to_dict
from .wedding import StalePlan, Wedding

WEDDING_DAYS = 7
PREVIEW_SECONDS = 30 * 60


def _pack(data: dict) -> bytes:
    return gzip.compress(json.dumps(data, separators=(",", ":")).encode())


def _unpack(blob) -> dict:
    raw = blob.value if hasattr(blob, "value") else blob
    return json.loads(gzip.decompress(raw))


class DynamoStore:
    def __init__(self, table_name: str, client=None):
        if client is None:
            import boto3
            client = boto3.client("dynamodb")
        self.db, self.table = client, table_name

    def _item(self, key: str) -> dict | None:
        item = self.db.get_item(TableName=self.table, Key={"id": {"S": key}},
                                ConsistentRead=True).get("Item")
        if not item or int(item["expires_at"]["N"]) <= time.time():
            return None
        return item

    def get(self, wedding_id: str) -> Wedding | None:
        item = self._item("w#" + wedding_id)
        return wedding_from_dict(_unpack(item["data"]["B"])) if item else None

    def get_requests(self, wedding_id: str) -> list[dict]:
        item = self._item("r#" + wedding_id)
        return _unpack(item["data"]["B"]) if item else []

    def put_requests(self, wedding_id: str, requests: list[dict]) -> None:
        current = self._item("w#" + wedding_id)
        expires = int(current["expires_at"]["N"]) if current else int(time.time()) + WEDDING_DAYS * 86400
        self.db.put_item(TableName=self.table, Item={
            "id": {"S": "r#" + wedding_id}, "expires_at": {"N": str(expires)},
            "data": {"B": _pack(requests)}})

    def put(self, wedding: Wedding) -> None:
        version = wedding.plan.version
        current = self._item("w#" + wedding.id)
        expires = int(current["expires_at"]["N"]) if current else int(time.time()) + WEDDING_DAYS * 86400
        try:
            self.db.put_item(
                TableName=self.table,
                Item={"id": {"S": "w#" + wedding.id}, "version": {"N": str(version)},
                      "expires_at": {"N": str(expires)}, "data": {"B": _pack(wedding_to_dict(wedding))}},
                ConditionExpression="attribute_not_exists(id) OR version < :v",
                ExpressionAttributeValues={":v": {"N": str(version)}},
            )
        except self.db.exceptions.ConditionalCheckFailedException:
            raise StalePlan() from None

    def preview(self, wedding: Wedding) -> str:
        token = secrets.token_urlsafe(24)
        self.db.put_item(
            TableName=self.table,
            Item={"id": {"S": "p#" + token}, "wedding_id": {"S": wedding.id},
                  "expires_at": {"N": str(int(time.time()) + PREVIEW_SECONDS)},
                  "data": {"B": _pack(public_view(wedding))}},
        )
        return token

    def recall(self, wedding_id: str, token: str) -> Wedding | None:
        item = self._item("p#" + token)
        if not item or item["wedding_id"]["S"] != wedding_id:
            return None
        data = _unpack(item["data"]["B"])
        current = self.get(wedding_id)
        if current is None:
            return None
        history = wedding_to_dict(current)["plans"]
        if data["plan"]["version"] != history[-1]["version"] + 1:
            raise StalePlan()
        return wedding_from_dict({**data, "plans": [*history, data["plan"]]})
