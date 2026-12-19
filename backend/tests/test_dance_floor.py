"""The dance floor sits in front of the stage; elders are seated away from it."""
from shaadi.hall import preset_hall
from shaadi.models import Guest
from shaadi.solver import solve
from shaadi.wedding import Wedding


def test_dance_floor_faces_the_front_middle_tables():
    tables = preset_hall()
    near = [t for t in tables if t.near_dance_floor]
    assert [t.id for t in near] == [3, 4, 5, 6]
    assert all(t.row == 1 and t.loud for t in near)


def test_sample_seats_no_elder_or_infant_by_the_dance_floor():
    w = Wedding.create_sample()
    loud = {t.id for t in w.tables if t.loud}
    assert not [g.name for g in w.coming()
                if g.age_group in ("elder", "infant") and w.plan.assignment[g.id] in loud]


def test_solver_keeps_elders_off_dance_floor_tables():
    guests = [Guest(f"g{i}", f"Guest {i}", f"F{i}", age_group="elder") for i in range(30)]
    r = solve(guests, preset_hall(), [])
    loud = {t.id for t in preset_hall() if t.loud}
    assert r.ok and not {r.assignment[g.id] for g in guests} & loud
