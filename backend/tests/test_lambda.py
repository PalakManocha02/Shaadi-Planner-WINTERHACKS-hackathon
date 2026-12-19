"""Lambda entry point and DynamoDB store, without AWS (a fake DynamoDB client)."""
import json
import time

import pytest

from lambda_handler import handler
from shaadi.api import MemoryStore
from shaadi.dynamo_store import DynamoStore
from shaadi.wedding import StalePlan, Wedding


class FakeDynamo:
    """Just enough of the DynamoDB client: get_item, put_item and the version condition."""

    class exceptions:
        class ConditionalCheckFailedException(Exception):
            pass

    def __init__(self):
        self.items = {}

    def get_item(self, TableName, Key, ConsistentRead=False):
        item = self.items.get(Key["id"]["S"])
        return {"Item": item} if item else {}

    def put_item(self, TableName, Item, ConditionExpression=None, ExpressionAttributeValues=None):
        current = self.items.get(Item["id"]["S"])
        if ConditionExpression and current and \
                int(current["version"]["N"]) >= int(ExpressionAttributeValues[":v"]["N"]):
            raise self.exceptions.ConditionalCheckFailedException()
        self.items[Item["id"]["S"]] = Item


def event(method, path, body=None):
    return {"rawPath": path, "requestContext": {"http": {"method": method}},
            "body": json.dumps(body) if body is not None else None, "isBase64Encoded": False}


def test_handler_routes_api_gateway_events():
    store = MemoryStore()
    r = handler(event("POST", "/api/weddings", {"sample": True}), None, store)
    assert r["statusCode"] == 201
    wid = json.loads(r["body"])["id"]
    r = handler(event("GET", f"/api/weddings/{wid}"), None, store)
    assert r["statusCode"] == 200 and len(json.loads(r["body"])["guests"]) == 400


def test_handler_rejects_bad_json_and_large_bodies():
    store = MemoryStore()
    bad = event("POST", "/api/weddings")
    bad["body"] = "{not json"
    assert handler(bad, None, store)["statusCode"] == 400
    big = event("POST", "/api/weddings", {"csv": "x" * 200_001})
    assert handler(big, None, store)["statusCode"] == 413


def test_dynamo_store_round_trip_and_stale_versions():
    store = DynamoStore("weddings", client=FakeDynamo())
    w = Wedding.create_sample()
    store.put(w)
    again = store.get(w.id)
    assert again.plan.assignment == w.plan.assignment
    with pytest.raises(StalePlan):
        store.put(w)  # same version again: someone else already saved it


def test_dynamo_store_previews_and_expiry():
    fake = FakeDynamo()
    store = DynamoStore("weddings", client=fake)
    w = Wedding.create_sample()
    store.put(w)
    import copy
    candidate = copy.deepcopy(w)
    candidate.plans.append(copy.deepcopy(w.plan))
    candidate.plans[-1].version = w.plan.version + 1
    token = store.preview(candidate)
    assert store.recall(w.id, token).plan.version == w.plan.version + 1
    assert store.recall("someone-else-id", token) is None
    fake.items["w#" + w.id]["expires_at"] = {"N": str(int(time.time()) - 1)}
    assert store.get(w.id) is None, "expired weddings are gone even before TTL deletes them"


def test_full_flow_through_lambda_with_dynamo_store():
    store = DynamoStore("weddings", client=FakeDynamo())
    w = json.loads(handler(event("POST", "/api/weddings", {"sample": True}), None, store)["body"])
    url = f"/api/weddings/{w['id']}"
    r = handler(event("POST", url + "/previews", {"base_version": 1, "rules": [
        {"type": "cancel", "families": ["Gupta"]}], "protected": [], "release": []}), None, store)
    assert r["statusCode"] == 200, r["body"]
    token = json.loads(r["body"])["token"]
    r = handler(event("POST", url + "/apply", {"base_version": 1, "token": token}), None, store)
    assert r["statusCode"] == 200 and json.loads(r["body"])["plan"]["version"] == 2
    r = handler(event("POST", url + "/apply", {"base_version": 1, "token": token}), None, store)
    assert r["statusCode"] in (409, 410)
