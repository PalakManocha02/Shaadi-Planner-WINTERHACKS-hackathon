"""Keep away from the entrance or food: reading, solving, and the step-free clash."""
import copy

import pytest

from shaadi.agent import Reading, Request, _drafts
from shaadi.hall import HallSpec, build_hall
from shaadi.messages import read_local
from shaadi.models import Rule
from shaadi.solver import away_tables
from shaadi.wedding import NoPlan, Wedding


@pytest.fixture(scope="module")
def _base():
    return Wedding.create_sample()


@pytest.fixture
def wedding(_base):
    return copy.deepcopy(_base)


def only_draft(w, text):
    drafts = read_local(w, text)["drafts"]
    assert len(drafts) == 1, drafts
    return drafts[0]


@pytest.mark.parametrize("text", [
    "Kamla Sharma ko thand lagti hai, gate se door bithao",
    "Kamla Sharma ko gate se door bithao",
    "Kamla Sharma ko gate ke paas mat bithao",
    "Keep Kamla Sharma away from the entrance",
    "Don't seat Kamla Sharma near the entrance",
])
def test_away_words_are_never_near(wedding, text):
    d = only_draft(wedding, text)
    assert d["type"] == "away" and d["zone"] == "entrance"
    assert d["choices"] == [["g1"]]


def test_near_still_means_near(wedding):
    for text in ["Kamla Sharma ko gate ke paas bithao", "Seat Kamla Sharma near the door"]:
        d = only_draft(wedding, text)
        assert (d["type"], d["zone"]) == ("near", "entrance")


def test_people_apart_is_unchanged(wedding):
    d = only_draft(wedding, "Sharmaon ko Vermaon se door rakho")
    assert d["type"] == "apart"


@pytest.mark.parametrize("kind,who", [("near", ["Kamla Sharma"]), ("away", ["Kamla Sharma"]),
                                      ("apart", ["Kamla Sharma", "gate"])])
def test_model_reading_of_away_is_corrected(wedding, kind, who):
    src = "Kamla Sharma ko thand lagti hai, gate se door bithao"
    req = Request(source=src, kind=kind, who=who, zone="entrance" if kind != "apart" else None)
    d = _drafts(wedding, Reading(requests=[req]))["drafts"][0]
    assert (d.get("type"), d.get("zone")) == ("away", "entrance")


def test_model_near_with_unclear_away_words_asks(wedding):
    req = Request(source="Seat Kamla far off near the gate", kind="near", who=["Kamla"], zone="entrance")
    d = _drafts(wedding, Reading(requests=[req]))["drafts"][0]
    assert "issue" in d and "type" not in d


def test_away_zone_is_two_lines_nearest_the_place():
    tables = build_hall(HallSpec(rows=3, columns=5, seats_per_table=10, entrance="right", food="left",
                                 dance_floor=False))
    by_id = {t.id: t for t in tables}
    assert {by_id[i].col for i in away_tables(tables, "entrance")} == {4, 5}
    assert {by_id[i].col for i in away_tables(tables, "food")} == {1, 2}


def test_solver_keeps_guest_out_of_entrance_columns(wedding):
    blocked = away_tables(wedding.tables, "entrance")
    guest = next(g for g in wedding.coming()
                 if wedding.plan.assignment[g.id] in blocked and not g.mobility_need)
    rule = Rule(id="r-away", type="away", guests=[guest.id], zone="entrance", status="approved")
    wedding.reseat([rule], wedding.plan.version)
    assert wedding.plan.assignment[guest.id] not in blocked


def test_step_free_guest_gets_a_heater_offer_not_a_move(wedding):
    kamla = next(g for g in wedding.coming() if g.name == "Kamla Sharma")
    assert kamla.mobility_need
    before = dict(wedding.plan.assignment)
    rule = Rule(id="r-away", type="away", guests=[kamla.id], zone="entrance", status="approved")
    with pytest.raises(NoPlan) as e:
        wedding.reseat([rule], wedding.plan.version)
    clash = e.value.clash
    assert clash.kind == "access_away" and "step-free" in clash.message
    assert clash.heater_table == before[kamla.id] and clash.guest_id == kamla.id
    assert wedding.plan.assignment == before
