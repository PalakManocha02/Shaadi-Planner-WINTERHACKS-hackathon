"""Records shared by the CSV loader, the solver and the API.

These have no AWS dependency, so everything here runs and tests on a laptop.
"""
from __future__ import annotations

from dataclasses import dataclass, field, asdict
from typing import Literal

AgeGroup = Literal["infant", "child", "adult", "elder"]
AGE_GROUPS: tuple[str, ...] = ("infant", "child", "adult", "elder")

HALL_ROWS, HALL_COLUMNS = 5, 8
TABLE_CAPACITY = 10
MAX_GUESTS = HALL_ROWS * HALL_COLUMNS * TABLE_CAPACITY


@dataclass
class Guest:
    id: str
    name: str
    family: str
    known_as: str = ""
    side: str = ""
    age_group: AgeGroup = "adult"
    mobility_need: bool = False
    tags: list[str] = field(default_factory=list)
    status: Literal["coming", "cancelled"] = "coming"
    group: str = ""
    notes: str = ""
    links: list[str] = field(default_factory=list)

    def to_dict(self) -> dict:
        return asdict(self)


@dataclass(frozen=True)
class Table:
    id: int
    capacity: int
    row: int  # 1 is nearest the stage
    col: int  # 1 is nearest the entrance
    step_free: bool = False
    near_entrance: bool = False
    near_food: bool = False
    near_hot_counter: bool = False
    near_speakers: bool = False
    stroller_space: bool = False
    near_dance_floor: bool = False

    @property
    def loud(self) -> bool:
        """Next to the dance floor or its speakers: no place for elders or infants."""
        return self.near_speakers or self.near_dance_floor

    def to_dict(self) -> dict:
        return asdict(self)


RuleType = Literal["cancel", "add", "apart", "together", "near", "away"]
Zone = Literal["entrance", "food"]


@dataclass
class Rule:
    """One seating change drafted from a message and approved by the planner.

    cancel   guests          remove these guests
    add      family, count   add `count` guests to `family` (names optional)
    apart    families/guests no table holds members of two groups
    together guests          these guests share one table
    near     guests, zone    these guests sit at a table in the zone
    away     guests, zone    these guests sit outside the two table lines nearest the zone
    """

    id: str
    type: RuleType
    guests: list[str] = field(default_factory=list)
    families: list[str] = field(default_factory=list)
    zone: Zone | None = None
    count: int | None = None
    names: list[str] = field(default_factory=list)
    source: str = ""
    status: Literal["draft", "approved", "rejected"] = "draft"

    def to_dict(self) -> dict:
        return asdict(self)
