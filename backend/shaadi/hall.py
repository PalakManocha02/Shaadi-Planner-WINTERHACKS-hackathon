"""The preset hall: fifteen round tables of 10 in three rows of five.

Tables are numbered left to right from the stage. The entrance is on the
left (column 1) and the food counters on the right (column 5).
"""
from __future__ import annotations

from .models import Table, TABLE_CAPACITY

STEP_FREE_NEAR_ENTRANCE = {1, 6, 11}
NEAR_FOOD = {5, 10, 15}
NEAR_HOT_COUNTER = {5}
NEAR_SPEAKERS = {2, 3, 4}
STROLLER_SPACE = {6, 11, 12, 15}

ZONES = {
    "entrance": STEP_FREE_NEAR_ENTRANCE,
    "food": NEAR_FOOD,
}


def preset_hall() -> list[Table]:
    tables = []
    for n in range(1, 16):
        row, col = (n - 1) // 5 + 1, (n - 1) % 5 + 1
        tables.append(
            Table(
                id=n,
                capacity=TABLE_CAPACITY,
                row=row,
                col=col,
                step_free=n in STEP_FREE_NEAR_ENTRANCE,
                near_entrance=n in STEP_FREE_NEAR_ENTRANCE,
                near_food=n in NEAR_FOOD,
                near_hot_counter=n in NEAR_HOT_COUNTER,
                near_speakers=n in NEAR_SPEAKERS,
                stroller_space=n in STROLLER_SPACE,
            )
        )
    return tables
