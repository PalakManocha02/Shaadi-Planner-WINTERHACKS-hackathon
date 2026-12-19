"""F2 first plan, F6 re-seating, F8 clashes, and the PRD's solver tests."""
from collections import Counter, defaultdict

import pytest

from shaadi.guests_csv import parse_guest_csv
from shaadi.hall import NEAR_FOOD, NEAR_HOT_COUNTER, NEAR_SPEAKERS, STEP_FREE_NEAR_ENTRANCE, \
    STROLLER_SPACE, preset_hall
from shaadi.models import Guest, Rule
from shaadi.sample import sample_csv
from shaadi.solver import solve
from shaadi.wedding import MAKE_SPACE, NoPlan, StalePlan, Wedding


@pytest.fixture(scope="module")
def sample_guests():
    return parse_guest_csv(sample_csv()).guests


@pytest.fixture
def wedding(sample_guests, _base):
    import copy
    return copy.deepcopy(_base)


@pytest.fixture(scope="module")
def _base():
    return Wedding.create_sample()


def ids(w: Wedding, family: str) -> list[str]:
    return [g.id for g in w.coming() if g.family == family]


def check_fixed_rules(w: Wedding):
    a = w.plan.assignment
    coming = w.coming()
    assert set(a) == {g.id for g in coming}, "every guest has exactly one seat"
    load = Counter(a.values())
    assert max(load.values()) <= 10
    for g in coming:
        if g.mobility_need:
            assert a[g.id] in STEP_FREE_NEAR_ENTRANCE
    for r in w.rules:
        if r.type == "apart":
            tables = [{a[g.id] for g in coming if g.family == f} for f in r.families]
            assert not set.intersection(*tables)
        if r.type == "together":
            assert len({a[g] for g in r.guests if g in a}) == 1
        if r.type == "near":
            zone = STEP_FREE_NEAR_ENTRANCE if r.zone == "entrance" else NEAR_FOOD
            assert all(a[g] in zone for g in r.guests if g in a)


# ---- F2 first seating plan -------------------------------------------------

def test_first_plan_keeps_every_fixed_rule(sample_guests):
    w = Wedding.create(sample_guests)
    check_fixed_rules(w)
    assert w.plan.seconds < 10


def test_frozen_sample_plan_keeps_every_fixed_rule(wedding):
    check_fixed_rules(wedding)
    fam = {g.id: g.family for g in wedding.guests}
    a = wedding.plan.assignment
    sharma = {a[g] for g in a if fam[g] == "Sharma"}
    verma = {a[g] for g in a if fam[g] == "Verma"}
    assert sharma & verma, "main scenario starts with Sharmas and Vermas together"


def test_first_plan_keeps_small_families_together(wedding):
    a = wedding.plan.assignment
    tables = defaultdict(set)
    sizes = Counter(g.family for g in wedding.coming())
    for g in wedding.coming():
        tables[g.family].add(a[g.id])
    for fam, ts in tables.items():
        need = -(-sizes[fam] // 10)
        assert len(ts) == need, f"{fam} uses {len(ts)} tables"


def test_family_with_elder_and_child_is_placed_for_the_elder():
    guests = [
        Guest("g1", "Nani", "Rao", age_group="elder"),
        Guest("g2", "Mum", "Rao"), Guest("g3", "Kid", "Rao", age_group="child"),
    ]
    r = solve(guests, preset_hall(), [])
    assert len(set(r.assignment.values())) == 1
    assert r.assignment["g1"] in STEP_FREE_NEAR_ENTRANCE


def test_guest_needs_placement_on_empty_hall():
    guests = [
        Guest("g1", "Dadi", "A", age_group="elder"),
        Guest("g2", "Baby", "B", age_group="infant"), Guest("g3", "Ma", "B"),
        Guest("g4", "Kid", "C", age_group="child"), Guest("g5", "Pa", "C"),
    ]
    a = solve(guests, preset_hall(), []).assignment
    assert a["g1"] in STEP_FREE_NEAR_ENTRANCE and a["g1"] not in NEAR_SPEAKERS
    assert a["g2"] in STROLLER_SPACE and a["g2"] not in NEAR_SPEAKERS and a["g3"] == a["g2"]
    assert a["g4"] in NEAR_FOOD and a["g4"] not in NEAR_HOT_COUNTER and a["g5"] == a["g4"]


# ---- F6 re-seating -----------------------------------------------------------

def test_cancelling_a_family_moves_nobody(wedding):
    plan = wedding.reseat([Rule("r1", "cancel", families=["Gupta"], status="approved")], 1)
    assert len(plan.cancelled) == 6 and plan.moves == []


def test_main_scenario(wedding):
    rules = [
        Rule("r1", "cancel", guests=ids(wedding, "Gupta"), status="approved"),
        Rule("r2", "add", families=["Mehra"], count=5, status="approved"),
        Rule("r3", "apart", families=["Sharma", "Verma"], status="approved"),
    ]
    plan = wedding.reseat(rules, 1)
    check_fixed_rules(wedding)
    assert len(plan.cancelled) == 6 and len(plan.added) == 5
    assert [g.name for g in wedding.guests if g.id in plan.added][:2] == \
        ["Mehra guest 1", "Mehra guest 2"]
    assert plan.minimum_moves and len(plan.moves) == 5
    by_id = {g.id: g for g in wedding.coming()}
    a = plan.assignment
    for g in by_id.values():  # no infant or child left without a grown-up of their family
        if g.age_group in ("infant", "child"):
            assert any(a[o.id] == a[g.id] and o.family == g.family
                       and o.age_group in ("adult", "elder") for o in by_id.values()), g.name
    for m in plan.moves:
        assert m.reason, m
    assert plan.seconds < 10


def test_keeping_two_families_apart_moves_only_what_is_needed(wedding):
    plan = wedding.reseat([Rule("r1", "apart", families=["Sharma", "Verma"],
                                status="approved")], 1)
    check_fixed_rules(wedding)
    assert plan.minimum_moves
    # Both families have a step-free elder and share table 1; one family
    # (5 people) must leave, plus whoever has to make space for them.
    assert len(plan.moves) == 10
    assert any(m.reason != MAKE_SPACE for m in plan.moves)


def test_earlier_rules_hold_after_every_change(wedding):
    wedding.reseat([Rule("r1", "apart", families=["Sharma", "Verma"], status="approved")], 1)
    wedding.reseat([Rule("r2", "cancel", families=["Gupta"], status="approved"),
                    Rule("r3", "add", families=["Verma"], count=3, status="approved")], 2)
    check_fixed_rules(wedding)
    wedding.reseat([Rule("r4", "near", guests=ids(wedding, "Singh")[:2], zone="food",
                         status="approved")], 3)
    check_fixed_rules(wedding)
    assert [r.id for r in wedding.rules] == ["r1", "r2", "r3", "r4"]


def test_stale_plan_version_is_refused(wedding):
    with pytest.raises(StalePlan):
        wedding.reseat([], 7)


# ---- F8 clashes --------------------------------------------------------------

def test_adding_one_guest_to_full_hall_is_1_seat_short(wedding):
    with pytest.raises(NoPlan) as e:
        wedding.reseat([Rule("r1", "add", families=["Mehra"], count=1, status="approved")], 1)
    assert e.value.clash.message == "1 seat short"
    assert wedding.plan.version == 1 and len(wedding.coming()) == 400, "old plan stays"


def test_together_plus_apart_names_a_clashing_rule(wedding):
    a, b = ids(wedding, "Sharma")[3], ids(wedding, "Kapoor")[4]
    with pytest.raises(NoPlan) as e:
        wedding.reseat([
            Rule("r1", "together", guests=[a, b], status="approved"),
            Rule("r2", "apart", guests=[a, b], status="approved"),
        ], 1)
    clash = e.value.clash
    assert clash.kind == "rule" and clash.rule_id in {"r1", "r2"}
    assert "Riya" in clash.message
    assert wedding.plan.version == 1


def test_too_many_step_free_guests_reported_as_a_number():
    guests = [Guest(f"g{i}", f"G{i}", f"F{i}", mobility_need=True) for i in range(52)]
    r = solve(guests, preset_hall(), [])
    assert not r.ok and r.clash.message == "2 step-free seats short"


def test_full_board_coordinates_access_and_family_packing():
    tables = preset_hall()
    assert len(tables) == 40 and sum(t.capacity for t in tables) == 400
    assert {(t.row, t.col) for t in tables} == {(r, c) for r in range(1, 6) for c in range(1, 9)}
    assert all(t.step_free == t.near_entrance == (t.col == 1) for t in tables)
    assert all(t.near_food == (t.col == 8) for t in tables)
    guests = [Guest(f"g{i}", f"Guest {i}", f"Group {i // 5}", mobility_need=i % 5 == 0 and i < 50)
              for i in range(400)]
    w = Wedding.create(guests)
    check_fixed_rules(w)
    assert all(len({w.plan.assignment[g.id] for g in guests if g.family == family}) == 1
               for family in {g.family for g in guests})
    for g in guests:
        g.mobility_need = int(g.id[1:]) % 5 == 0 and int(g.id[1:]) < 250
    check_fixed_rules(Wedding.create(guests))


def test_full_board_can_exchange_a_pair_with_held_seats():
    w = Wedding.create_sample()
    original = w.plan.assignment
    plan = w.reseat([Rule("r1", "together", guests=["g1", "g29"], status="approved")],
                    1, protected=("g1", "g2"))
    check_fixed_rules(w)
    assert plan.minimum_moves and len(plan.moves) == 2
    assert plan.assignment["g1"] == original["g1"] == plan.assignment["g29"]
    assert plan.assignment["g2"] == original["g2"]
