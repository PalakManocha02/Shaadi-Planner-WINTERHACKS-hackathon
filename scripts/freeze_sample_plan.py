"""Solve the sample wedding once and save the plan, so the demo hall is the
same on every visit. Retries until the Sharmas and Vermas share a table, the
starting point of the main scenario. Run from the repo root:

    .venv/bin/python scripts/freeze_sample_plan.py
"""
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "backend"))

from shaadi.guests_csv import parse_guest_csv  # noqa: E402
from shaadi.hall import preset_hall  # noqa: E402
from shaadi.sample import SAMPLE_PLAN_PATH, sample_csv  # noqa: E402
from shaadi.solver import solve  # noqa: E402

guests = parse_guest_csv(sample_csv()).guests
fam = {g.id: g.family for g in guests}
for attempt in range(10):
    r = solve(guests, preset_hall(), [])
    assert r.ok and r.optimal
    tables = lambda f: {t for gid, t in r.assignment.items() if fam[gid] == f}  # noqa: E731
    if tables("Sharma") & tables("Verma"):
        SAMPLE_PLAN_PATH.write_text(json.dumps(
            {"assignment": r.assignment, "scores": r.scores}, indent=1) + "\n")
        print(f"saved after {attempt + 1} solve(s): {r.scores}")
        break
else:
    sys.exit("Sharmas and Vermas never shared a table")
