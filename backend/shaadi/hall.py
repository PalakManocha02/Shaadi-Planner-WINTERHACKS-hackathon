"""Forty round tables. The stage is above rank 5 on the seating board.

Tables are numbered left to right from the stage. The entrance is on the
left (file A) and the food counters on the right (file H).
"""
from __future__ import annotations

from .models import HALL_COLUMNS, HALL_ROWS, TABLE_CAPACITY, Table

STEP_FREE_NEAR_ENTRANCE = {1 + i * HALL_COLUMNS for i in range(HALL_ROWS)}
NEAR_FOOD = {(i + 1) * HALL_COLUMNS for i in range(HALL_ROWS)}
NEAR_HOT_COUNTER = {HALL_COLUMNS}
NEAR_SPEAKERS = {3, 4, 5, 6}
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
            )
        )
    return tables
