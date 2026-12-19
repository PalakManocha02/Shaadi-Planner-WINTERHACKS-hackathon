"""Rebuild the fictional 400-person CSV and its curated starting board."""
from collections import defaultdict
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from shaadi.guests_csv import parse_guest_csv  # noqa: E402
from shaadi.hall import preset_hall  # noqa: E402
from shaadi.sample import SAMPLE_PLAN_PATH, VISITORS, sample_csv  # noqa: E402

csv = sample_csv()
parsed = parse_guest_csv(csv)
assert parsed.ok and not parsed.duplicates
families = defaultdict(list)
for guest in parsed.guests:
    families[guest.family].append(guest.id)

# Leave a step-free destination when the Guptas cancel. Seat the Agarwal
# family across two tables, keeping their infant with a parent.
agarwal = families["Agarwal"]
families["Agarwal"] = agarwal[:2] + agarwal[3:11]
families["Agarwal2"] = [agarwal[2], agarwal[11]]
hosts = {
    1: "Sharma Verma", 2: "Malhotra", 7: "Bansal Roy", 8: "Singh Rao",
    9: "Gupta Menon", 10: "Chopra Mehra", 16: "Reddy Saxena",
    17: "Agarwal", 24: "Joshi Sethi Desai Gill", 25: "Patel Agarwal2",
    32: "Iyer Das", 33: "Khanna Shah Nair", 34: "Bhatia Mitra Bose",
    39: "Tiwari Thomas Kohli Khan", 40: "Kapoor Sen",
}
pairs = list(zip(*(group[2].split() for group in VISITORS), strict=True))
# Tables 3 to 6 face the dance floor. Pair 0 brings elders, so trade it with
# pair 5 (no elders) and keep every elder away from the dance floor.
pairs[0], pairs[5] = pairs[5], pairs[0]
visitors = iter(pairs)
assignment = {}
for table in preset_hall():
    names = hosts[table.id].split() if table.id in hosts else next(visitors)
    seats = [gid for family in names for gid in families[family]]
    assert len(seats) == table.capacity, (table.id, names)
    assignment.update(dict.fromkeys(seats, table.id))
assert set(assignment) == {g.id for g in parsed.guests}
SAMPLE_PLAN_PATH.write_text(json.dumps({"assignment": assignment}, indent=1) + "\n")
(ROOT / "data/sample_wedding.csv").write_text(csv, encoding="utf-8")
