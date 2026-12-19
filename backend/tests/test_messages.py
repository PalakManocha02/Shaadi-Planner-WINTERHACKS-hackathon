from shaadi.api import MemoryStore, handle
from shaadi.messages import read_local
from shaadi.wedding import Wedding


def test_demo_message_is_reviewable_and_read_only():
    store = MemoryStore()
    _, w = handle("POST", "/weddings", {"sample": True}, store)
    url = "/weddings/" + w["id"]
    text = ("Chachaji’s family of 6 isn’t coming. Mehra ji ke saath 5 log aur aa rahe hain. "
            "And please keep the Sharmas away from the Vermas.")
    code, result = handle("POST", url + "/messages", {"text": text}, store, read_local)
    assert code == 200
    cancel, add, apart = result["drafts"]
    assert cancel["type"] == "cancel" and cancel["choices"] == [["f:Gupta"]]
    assert add["type"] == "add" and add["count"] == 5 and add["choices"] == [["f:Mehra"]]
    assert apart["type"] == "apart" and apart["choices"] == [["f:Sharma"], ["f:Verma"]]
    assert handle("GET", url, None, store)[1]["plan"] == w["plan"]


def test_ambiguous_nickname_and_unsupported_phrases_are_never_silently_guessed():
    drafts = read_local(Wedding.create_sample(),
                        "Seat Riya and Nani together. Dadi near the buffet. "
                        "Don't cancel Chachaji. Cancel Unknown. Zoya Khan nahi aa rahi hai.")["drafts"]
    assert drafts[0]["choices"] == [["g4", "g25"], ["g1"]]
    assert drafts[1]["choices"] == [["g6"]] and drafts[1]["zone"] == "food"
    assert "issue" in drafts[2] and "issue" in drafts[3]
    assert drafts[4]["type"] == "cancel" and drafts[4]["choices"] == [["g135"]]


def test_uploaded_names_and_case_variants_use_the_current_roster():
    store = MemoryStore()
    _, w = handle("POST", "/weddings", {"csv":
        "name,family,known_as\nKim Chen,Chen,KC\nMing Chen,Chen,Mimi\nS Abu,Abu,KC"}, store)
    drafts = read_local(store.get(w["id"]), "KC near door. Cancel the Chen family. Add 2 to Abu.")["drafts"]
    assert drafts[0]["choices"] == [["g1", "g3"]]
    assert drafts[1]["choices"] == [["f:Chen"]]
    assert drafts[2]["choices"] == [["f:Abu"]] and drafts[2]["count"] == 2
