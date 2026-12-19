"""Custom halls: described by the planner or drafted from photos by Amazon Nova."""
import base64
import os
import pathlib

import pytest

from shaadi.api import MemoryStore, handle
from shaadi.hall import HallSpec, build_hall, parse_hall
from shaadi.hall_agent import HallReading, decode_photos, draft_from_reading

HALL = {"rows": 4, "columns": 6, "seats_per_table": 8, "entrance": "right", "food": "back", "dance_floor": True}
JPEG = "data:image/jpeg;base64," + base64.b64encode(b"\xff\xd8\xff\xe0fake").decode()


def test_parse_hall_checks_every_field():
    assert parse_hall(HALL) == (HallSpec(4, 6, 8, "right", "back", True), None)
    for bad, reason in [({**HALL, "rows": 0}, "Rows"), ({**HALL, "columns": 13}, "Columns"),
                        ({**HALL, "seats_per_table": "8"}, "Seats per table"),
                        ({**HALL, "rows": 10, "columns": 12}, "up to 60 tables"),
                        ({**HALL, "food": "front"}, "food"), ({**HALL, "food": "right"}, "different sides")]:
        spec, message = parse_hall(bad)
        assert spec is None and reason in message, (bad, message)


def test_build_hall_places_entrance_food_and_dance_floor():
    tables = build_hall(HallSpec(4, 6, 8, "right", "back", True))
    assert len(tables) == 24 and all(t.capacity == 8 for t in tables)
    assert {t.id for t in tables if t.step_free} == {6, 12, 18, 24}  # right-hand column
    assert {t.id for t in tables if t.near_food} == {19, 20, 21, 22, 23, 24}  # back row
    assert [t.id for t in tables if t.near_hot_counter] == [21]
    assert {t.id for t in tables if t.near_dance_floor} == {2, 3, 4, 5}  # front row, middle
    assert not any(t.near_dance_floor for t in build_hall(HallSpec(dance_floor=False)))


def test_preview_and_create_weddings_in_a_custom_hall():
    store = MemoryStore()
    status, body = handle("POST", "/api/halls/preview", {"hall": HALL}, store)
    assert status == 200 and body["seats"] == 192 and len(body["tables"]) == 24
    assert handle("POST", "/api/halls/preview", {"hall": {**HALL, "rows": 99}}, store)[0] == 400

    csv = "name,family\n" + "".join(f"Guest {i},Family {i // 4}\n" for i in range(60))
    status, w = handle("POST", "/api/weddings", {"csv": csv, "hall": HALL}, store)
    assert status == 201 and len(w["tables"]) == 24
    assert all(1 <= t <= 24 for t in w["plan"]["assignment"].values())

    # The 400-guest sample does not fit 192 seats: say how many are missing.
    status, body = handle("POST", "/api/weddings", {"sample": True, "hall": HALL}, store)
    assert status == 422 and "208 seats short" in body["error"]
    big = {**HALL, "rows": 5, "columns": 10}
    status, w = handle("POST", "/api/weddings", {"sample": True, "hall": big}, store)
    assert status == 201 and w["sample"] and len(w["tables"]) == 50


def test_read_photos_validates_and_uses_the_reader():
    store = MemoryStore()
    assert handle("POST", "/api/halls/read", {"photos": []}, store)[0] == 400
    assert handle("POST", "/api/halls/read", {"photos": ["aGVsbG8="]}, store)[0] == 400  # not a JPEG
    assert handle("POST", "/api/halls/read", {"photos": [JPEG] * 5}, store)[0] == 400
    assert handle("POST", "/api/halls/read", {"photos": [JPEG]}, store)[0] == 503  # no reader
    seen = []
    status, body = handle("POST", "/api/halls/read", {"photos": [JPEG]}, store,
                          hall_reader=lambda photos: seen.append(photos) or {"hall": HALL, "notes": []})
    assert status == 200 and body["hall"] == HALL and seen[0][0].startswith(b"\xff\xd8")
    status, body = handle("POST", "/api/halls/read", {"photos": [JPEG]}, store,
                          hall_reader=lambda photos: {"error": "try again"})
    assert status == 503 and body["error"] == "try again"
    assert decode_photos(["!!!"])[1]


def test_draft_clamps_numbers_and_flags_what_was_not_seen():
    reading = HallReading(visible_tables=30, rows=40, columns=30, seats_per_table=2, stage_seen=True,
                          entrance_side="left", food_side="unknown", dance_floor_seen=False,
                          notes=["Round tables", " "])
    draft = draft_from_reading(reading)
    hall = draft["hall"]
    assert hall["columns"] == 12 and hall["rows"] * hall["columns"] <= 60 and hall["seats_per_table"] == 4
    assert hall["entrance"] == "left" and hall["food"] == "right" and draft["unsure"] == ["food"]
    assert parse_hall(hall)[1] is None and draft["notes"] == ["Round tables"]


@pytest.mark.skipif(os.environ.get("SHAADI_LIVE_BEDROCK") != "1", reason="set SHAADI_LIVE_BEDROCK=1")
def test_live_nova_drafts_a_hall_from_a_photo():
    from shaadi.hall_agent import read_hall_photos
    photo = pathlib.Path(os.environ["SHAADI_HALL_PHOTO"]).read_bytes()
    draft = read_hall_photos([photo])
    assert "error" not in draft and parse_hall(draft["hall"])[1] is None, draft
