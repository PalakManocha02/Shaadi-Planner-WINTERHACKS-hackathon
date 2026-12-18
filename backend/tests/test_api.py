"""The four API calls and their error codes."""
from shaadi.api import MemoryStore, handle


def test_sample_wedding_round_trip():
    store = MemoryStore()
    status, w = handle("POST", "/api/weddings", {"sample": True}, store)
    assert status == 201 and len(w["guests"]) == 140 and w["plan"]["version"] == 1
    assert len(w["id"]) >= 20, "ids are hard to guess"
    status, again = handle("GET", f"/api/weddings/{w['id']}", None, store)
    assert status == 200 and again["plan"]["assignment"] == w["plan"]["assignment"]


def test_bad_csv_is_400_with_rows():
    status, body = handle("POST", "/weddings", {"csv": "name,family\n,Sharma\n"}, MemoryStore())
    assert status == 400 and body["rows"] == [{"line": 2, "reason": "Name is missing"}]


def test_unknown_wedding_is_404():
    status, _ = handle("GET", "/weddings/doesnotexist123", None, MemoryStore())
    assert status == 404


def test_plans_409_422_and_200():
    store = MemoryStore()
    _, w = handle("POST", "/weddings", {"sample": True}, store)
    url = f"/weddings/{w['id']}/plans"
    status, _ = handle("POST", url, {"base_version": 9, "rules": [{"type": "cancel"}]}, store)
    assert status == 409
    status, body = handle("POST", url, {"base_version": 1, "rules": [
        {"type": "add", "families": ["Mehra"], "count": 11}]}, store)
    assert status == 422 and body["error"] == "1 seat short"
    status, body = handle("POST", url, {"base_version": 1, "rules": [
        {"type": "cancel", "families": ["Gupta"], "source": "isn't coming"}]}, store)
    assert status == 200 and body["plan"]["version"] == 2 and body["plan"]["moves"] == []
    assert body["rules"][0]["id"] == "r1"


def test_message_without_reader_is_503_and_long_message_400():
    store = MemoryStore()
    _, w = handle("POST", "/weddings", {"sample": True}, store)
    url = f"/weddings/{w['id']}/messages"
    assert handle("POST", url, {"text": "x" * 1001}, store)[0] == 400
    assert handle("POST", url, {"text": "Mehra ji ke saath 5 log"}, store)[0] == 503
