"""Planner, bride's side and groom's side views: families can ask, only the planner decides."""
import json

from shaadi.api import MemoryStore, handle

BRIDE_TEXT = "Please keep the Sharmas away from the Vermas."
GROOM_TEXT = "Can Nikhil sit with his college friends?"


def wedding(store):
    _, w = handle("POST", "/weddings", {"sample": True}, store)
    return "/weddings/" + w["id"]


def ask(store, url, side, text):
    return handle("POST", url + "/requests", {"text": text}, store, view=side)


def test_family_cannot_approve_reseat_or_edit():
    store = MemoryStore()
    url = wedding(store)
    rules = {"base_version": 1, "rules": [{"type": "apart", "families": ["Sharma", "Verma"]}]}
    for side in ("bride", "groom"):
        for sub, body in [("previews", rules), ("plans", rules), ("apply", {"base_version": 1, "token": "x"}),
                          ("undo", {"base_version": 1}), ("guests", {"base_version": 1, "guest": {}}),
                          ("messages", {"text": "hi"})]:
            status, reply = handle("POST", url + "/" + sub, body, store, view=side)
            assert status == 403, (side, sub)
    _, req = ask(store, url, "bride", BRIDE_TEXT)
    rid = req["requests"][0]["id"]
    assert handle("POST", f"{url}/requests/{rid}/decline", {}, store, view="bride")[0] == 403
    assert handle("POST", f"{url}/requests/{rid}/decline", {}, store, view="groom")[0] == 403
    assert handle("GET", url, None, store)[1]["plan"]["version"] == 1


def test_family_never_sees_the_other_sides_messages():
    store = MemoryStore()
    url = wedding(store)
    assert ask(store, url, "bride", BRIDE_TEXT)[0] == 201
    assert ask(store, url, "groom", GROOM_TEXT)[0] == 201
    planner = handle("GET", url + "/requests", None, store)[1]["requests"]
    assert {r["text"] for r in planner} == {BRIDE_TEXT, GROOM_TEXT}
    bride_req = next(r for r in planner if r["side"] == "bride")

    # The planner reviews the bride's request through the normal flow and applies it.
    body = {"base_version": 1, "rules": [{"type": "apart", "families": ["Sharma", "Verma"],
                                          "source": "keep the Sharmas away from the Vermas"}]}
    status, preview = handle("POST", url + "/previews", body, store)
    assert status == 200
    status, _ = handle("POST", url + "/apply", {"base_version": 1, "token": preview["token"],
                                                 "request_id": bride_req["id"]}, store)
    assert status == 200

    groom_view = json.dumps(handle("GET", url, None, store, view="groom")[1])
    groom_requests = handle("GET", url + "/requests", None, store, view="groom")[1]["requests"]
    assert [r["text"] for r in groom_requests] == [GROOM_TEXT]
    for words in ("Sharmas away", "Sharma and Verma", "Vermas"):
        assert words not in groom_view and words not in json.dumps(groom_requests)

    bride_requests = handle("GET", url + "/requests", None, store, view="bride")[1]["requests"]
    assert [(r["text"], r["status"]) for r in bride_requests] == [(BRIDE_TEXT, "approved")]
    bride_view = handle("GET", url, None, store, view="bride")[1]
    assert len(bride_view["rules"]) == 1 and bride_view["view"] == "bride"
    assert all(m["reason"] == "Seat changed by the planner." for m in bride_view["plan"]["moves"])


def test_planner_declines_and_status_shows_to_that_side_only():
    store = MemoryStore()
    url = wedding(store)
    _, req = ask(store, url, "groom", GROOM_TEXT)
    rid = req["requests"][0]["id"]
    status, reply = handle("POST", f"{url}/requests/{rid}/decline", {}, store)
    assert status == 200 and reply["requests"][0]["status"] == "declined"
    assert handle("POST", f"{url}/requests/{rid}/decline", {}, store)[0] == 409
    assert handle("GET", url + "/requests", None, store, view="groom")[1]["requests"][0]["status"] == "declined"
    assert handle("GET", url + "/requests", None, store, view="bride")[1]["requests"] == []


def test_request_checks_and_unknown_views():
    store = MemoryStore()
    url = wedding(store)
    assert ask(store, url, "bride", "  ")[0] == 400
    assert ask(store, url, "bride", "x" * 1001)[0] == 400
    assert handle("POST", url + "/requests", {"text": "hi"}, store)[0] == 400   # planner must name a side
    assert handle("GET", url, None, store, view="aunty")[0] == 400
    assert handle("GET", url + "/requests", None, store, view="aunty")[0] == 400
