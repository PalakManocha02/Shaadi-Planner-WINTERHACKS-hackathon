from shaadi.api import MemoryStore, handle


def test_save_profile_updates_both_ends_and_respects_access_needs():
    store = MemoryStore()
    _, w = handle("POST", "/weddings", {
        "csv": "name,family,group,notes\nDev,Rao,Friends,Toast"
    }, store)
    assert not w["sample"] and w["guests"][0]["notes"] == "Toast"
    url = f"/weddings/{w['id']}/guests"
    profile = {"name": "Tara", "family": "Rao", "links": ["g1"], "mobility_need": True,
               "group": "Friends", "tags": ["VIP", "vip"], "notes": "Speech"}
    status, w = handle("POST", url, {"base_version": 1, "guest": profile}, store)
    assert status == 200
    assert w["guests"][0]["links"] == ["g2"]
    assert w["guests"][1]["tags"] == ["vip"]
    assert w["plan"]["assignment"]["g2"] in {t["id"] for t in w["tables"] if t["step_free"]}
    edit = {**w["guests"][0], "links": [], "name": "Dev Rao"}
    assert handle("POST", url, {"base_version": 1, "guest": edit}, store)[0] == 409
    status, updated = handle("POST", url, {"base_version": 2, "guest": edit}, store)
    assert status == 200 and updated["plan"]["assignment"] == w["plan"]["assignment"]
    assert updated["guests"][1]["links"] == []
    assert handle("GET", f"/weddings/{w['id']}", None, store)[1] == updated


def test_invalid_link_or_no_seats_keeps_previous_version():
    store = MemoryStore()
    csv = "name,family\n" + "".join(f"Guest {i},Family {i}\n" for i in range(400))
    _, w = handle("POST", "/weddings", {"csv": csv}, store)
    url = f"/weddings/{w['id']}"
    guest = {"name": "A", "family": "B"}
    for links, status in [(["missing"], 400), (["g1"], 422)]:
        assert handle("POST", url + "/guests", {
            "base_version": 1, "guest": {**guest, "links": links}
        }, store)[0] == status
    assert handle("GET", url, None, store)[1]["plan"] == w["plan"]
