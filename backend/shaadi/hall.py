"""Forty round tables of ten in five rows of eight.

Tables are numbered left to right, row 1 nearest the stage. The entrance is
on the left (column 1) and the food counters on the right (column 8). The
dance floor sits in front of the stage, between it and tables 3 to 6; its
speakers face those tables too, so elders and infants are seated elsewhere.
"""
from __future__ import annotations

from dataclasses import dataclass

from .models import HALL_COLUMNS, HALL_ROWS, TABLE_CAPACITY, Table

STEP_FREE_NEAR_ENTRANCE = {1 + i * HALL_COLUMNS for i in range(HALL_ROWS)}
NEAR_FOOD = {(i + 1) * HALL_COLUMNS for i in range(HALL_ROWS)}
NEAR_HOT_COUNTER = {HALL_COLUMNS}
NEAR_SPEAKERS = {3, 4, 5, 6}
NEAR_DANCE_FLOOR = {3, 4, 5, 6}
STROLLER_SPACE = {1, 9, 17, 25, 33, 34, 39, 40}

ZONES = {
    "entrance": STEP_FREE_NEAR_ENTRANCE,
    "food": NEAR_FOOD,
}


def preset_hall() -> list[Table]:
    tables = []
    for n in range(1, HALL_ROWS * HALL_COLUMNS + 1):
        row, col = divmod(n - 1, HALL_COLUMNS)
        tables.append(
            Table(
                id=n,
                capacity=TABLE_CAPACITY,
                row=row + 1,
                col=col + 1,
                step_free=n in STEP_FREE_NEAR_ENTRANCE,
                near_entrance=n in STEP_FREE_NEAR_ENTRANCE,
                near_food=n in NEAR_FOOD,
                near_hot_counter=n in NEAR_HOT_COUNTER,
                near_speakers=n in NEAR_SPEAKERS,
                stroller_space=n in STROLLER_SPACE,
                near_dance_floor=n in NEAR_DANCE_FLOOR,
            )
        )
    return tables


# ---- Custom halls -------------------------------------------------------------
# A planner describes their own room (or Amazon Nova drafts it from photos and
# the planner corrects it). The stage is always at the front, row 1.

SIDES = ("left", "right", "back")
LIMITS = {"rows": (1, 10), "columns": (1, 12), "seats_per_table": (4, 12)}
MAX_TABLES = 60


@dataclass(frozen=True)
class HallSpec:
    rows: int = HALL_ROWS
    columns: int = HALL_COLUMNS
    seats_per_table: int = TABLE_CAPACITY
    entrance: str = "left"
    food: str = "right"
    dance_floor: bool = True


def parse_hall(data: object) -> tuple[HallSpec | None, str | None]:
    """Validate a hall from the browser. Returns (spec, None) or (None, reason)."""
    if not isinstance(data, dict):
        return None, "Describe the hall first."
    values = {}
    for key, (low, high) in LIMITS.items():
        v = data.get(key)
        if not isinstance(v, int) or isinstance(v, bool) or not low <= v <= high:
            return None, f"{key.replace('_', ' ').capitalize()} must be a whole number from {low} to {high}."
        values[key] = v
    if values["rows"] * values["columns"] > MAX_TABLES:
        return None, f"A hall can have up to {MAX_TABLES} tables."
    for key in ("entrance", "food"):
        if data.get(key) not in SIDES:
            return None, f"Choose where the {key} is: left, right or back."
    if data["entrance"] == data["food"]:
        return None, "Put the entrance and the food on different sides."
    return HallSpec(**values, entrance=data["entrance"], food=data["food"],
                    dance_floor=bool(data.get("dance_floor", True))), None


def build_hall(spec: HallSpec) -> list[Table]:
    """Tables for a custom hall, numbered left to right from the stage."""
    rows, cols = spec.rows, spec.columns

    def on(side: str, row: int, col: int) -> bool:
        return {"left": col == 1, "right": col == cols, "back": row == rows}[side]

    first, last = cols // 4 + 1, cols - cols // 4
    tables = []
    for n in range(1, rows * cols + 1):
        row, col = divmod(n - 1, cols)
        row, col = row + 1, col + 1
        entrance, food = on(spec.entrance, row, col), on(spec.food, row, col)
        # The hot counter is the food table nearest the stage (or the middle of the back wall).
        hot = food and (row == 1 if spec.food != "back" else col == (cols + 1) // 2)
        loud = spec.dance_floor and row == 1 and first <= col <= last
        corner = row == rows and col in (1, cols)
        tables.append(Table(
            id=n, capacity=spec.seats_per_table, row=row, col=col,
            step_free=entrance, near_entrance=entrance, near_food=food, near_hot_counter=hot,
            near_speakers=loud, near_dance_floor=loud, stroller_space=entrance or corner,
        ))
    return tables
