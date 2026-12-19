"""Rehearsals never modify a live wedding until the exact result is accepted."""
from shaadi.api import MemoryStore, handle


def create(store):
    _, wedding = handle("POST", "/weddings", {"sample": True}, store)
    return "/weddings/" + wedding["id"], wedding


def test_alternate_endings_exact_apply_and_undo():
    store = MemoryStore()
    url, original = create(store)
    body = {"base_version": 1, "rules": [
        {"type": "cancel", "families": ["Gupta"]},
        {"type": "add", "families": ["Mehra"], "count": 5},
        {"type": "apart", "families": ["Sharma", "Verma"]},
    ]}
    status, first = handle("POST", url + "/previews", body, store)
    assert status == 200
    candidate = first["wedding"]
    assert len(candidate["plan"]["assignment"]) == 139
    assert candidate["previous_assignment"] == original["plan"]["assignment"]
    gid = candidate["plan"]["moves"][0]["guest_id"]
    status, second = handle("POST", url + "/previews", {**body, "protected": [gid]}, store)
    assert status == 200 and first["token"] != second["token"]
    assert second["wedding"]["plan"]["assignment"][gid] == original["plan"]["assignment"][gid]
    assert handle("GET", url, None, store)[1]["plan"] == original["plan"]
    other, _ = create(store)
    choice = {"base_version": 1, "token": first["token"], "assignment": {"g1": 99}}
    assert handle("POST", other + "/apply", choice, store)[0] == 410
    status, saved = handle("POST", url + "/apply", choice, store)
    assert status == 200 and saved == candidate
    assert handle("POST", url + "/apply", choice, store)[0] == 409
    assert handle("POST", url + "/apply", {"base_version": 2, "token": second["token"]}, store)[0] == 409
    assert handle("POST", url + "/undo", {"base_version": 1}, store)[0] == 409
    status, restored = handle("POST", url + "/undo", {"base_version": 2}, store)
    assert status == 200 and restored["plan"]["version"] == 3
    assert restored["plan"]["assignment"] == original["plan"]["assignment"]
    assert restored["guests"] == original["guests"] and restored["rules"] == []
    assert handle("POST", url + "/undo", {"base_version": 3}, store)[0] == 400


def test_failed_rehearsals_leave_the_wedding_untouched():
    store = MemoryStore()
    url, original = create(store)
    for changes, status in [
        ({"rules": [{"type": "add", "families": ["Gupta"], "count": 11}]}, 422),
        ({"rules": [{"type": "cancel", "guests": ["g1"]}], "protected": ["g1"]}, 400),
        ({"rules": [{"type": "apart", "guests": ["g1", "g6"]}], "protected": ["g1", "g6"]}, 422),
        ({"rules": [{"type": "cancel", "guests": ["g999"]}]}, 400),
        ({"rules": [{"type": "add", "families": ["Gupta"], "count": 4},
                    {"type": "cancel", "families": ["Gupta"]}]}, 400),
        ({"rules": [{"type": "cancel", "families": ["Sharma"]},
                    {"type": "together", "guests": ["g1", "g6"]}]}, 400),
        ({"rules": [{"type": "apart", "guests": ["g1"], "families": ["Sharma"]}]}, 400),
        ({"rules": [], "release": ["missing"]}, 400),
    ]:
        assert handle("POST", url + "/previews", {"base_version": 1, **changes}, store)[0] == status
    assert handle("GET", url, None, store)[1]["plan"] == original["plan"]


def test_release_and_restore_then_edit_invalidates_preview():
    store = MemoryStore()
    url, _ = create(store)
    _, wedding = handle("POST", url + "/plans", {"base_version": 1, "rules": [
        {"type": "near", "guests": ["g1"], "zone": "entrance"}]}, store)
    data = {"base_version": 2, "release": ["r1"], "rules": []}
    _, released = handle("POST", url + "/plans", data, store)
    assert released["rules"][0]["status"] == "rejected"
    _, restored = handle("POST", url + "/undo", {"base_version": 3}, store)
    assert restored["rules"] == wedding["rules"]
    _, preview = handle("POST", url + "/previews", {**data, "base_version": 4}, store)
    guest = {**restored["guests"][0], "notes": "Picked up pass"}
    assert handle("POST", url + "/guests", {"base_version": 4, "guest": guest}, store)[0] == 200
    assert handle("POST", url + "/apply", {"base_version": 4, "token": preview["token"]}, store)[0] == 409
    assert handle("POST", url + "/undo", {"base_version": 5}, store)[0] == 400
