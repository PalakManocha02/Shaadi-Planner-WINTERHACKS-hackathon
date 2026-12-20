"""A wedding: guests, tables, approved rules and every plan version.

This is the in-memory core the API wraps; storage (DynamoDB) only has to
save and load these fields.
"""
from __future__ import annotations

import secrets
from dataclasses import dataclass, field, replace

from .hall import preset_hall
from .models import Guest, Rule, Table
from .rules import apply_roster, plain_sentence
from .solver import Clash, SolveResult, check_swap, solve, DEFAULT_TIME_LIMIT

MAKE_SPACE = "moved to make space"


@dataclass
class Move:
    guest_id: str
    name: str
    from_table: int
    to_table: int
    reason: str


@dataclass
class Plan:
    version: int
    assignment: dict[str, int]
    moves: list[Move] = field(default_factory=list)
    rules_applied: list[str] = field(default_factory=list)
    released: list[str] = field(default_factory=list)
    protected: list[str] = field(default_factory=list)
    cancelled: list[str] = field(default_factory=list)
    added: list[str] = field(default_factory=list)
    optimal: bool = True
    scores: dict[str, int] = field(default_factory=dict)
    seconds: float = 0.0
    minimum_moves: bool = False
    swapped: bool = False

    @property
    def label(self) -> str:
        if self.optimal:
            return "Best seating"
        return "Minimum moves" if self.minimum_moves else "Suggested seating"


class StalePlan(Exception):
    """The plan changed since the page loaded (HTTP 409)."""


class NoPlan(Exception):
    """No valid plan exists (HTTP 422)."""

    def __init__(self, clash: Clash):
        super().__init__(clash.message)
        self.clash = clash


def new_wedding_id() -> str:
    return secrets.token_urlsafe(16)


@dataclass
class Wedding:
    id: str
    guests: list[Guest]
    tables: list[Table]
    rules: list[Rule] = field(default_factory=list)
    plans: list[Plan] = field(default_factory=list)
    sample: bool = False

    @classmethod
    def create(cls, guests: list[Guest], time_limit: float = DEFAULT_TIME_LIMIT,
               tables: list[Table] | None = None, sample: bool = False) -> "Wedding":
        w = cls(new_wedding_id(), guests, tables or preset_hall(), sample=sample)
        result = solve(guests, w.tables, [], None, time_limit)
        if not result.ok:
            raise NoPlan(result.clash)  # type: ignore[arg-type]
        w.plans.append(Plan(1, result.assignment, optimal=result.optimal,  # type: ignore[arg-type]
                            scores=result.scores, seconds=result.seconds, minimum_moves=result.minimum_moves))
        return w

    @classmethod
    def create_sample(cls, tables: list[Table] | None = None) -> "Wedding":
        """The sample wedding, with its frozen first plan in the standard hall.
        In a custom hall the solver seats the sample guests afresh."""
        from .guests_csv import parse_guest_csv
        from .sample import sample_csv, sample_plan, sample_profiles
        guests = parse_guest_csv(sample_csv()).guests
        sample_profiles(guests)
        if tables is not None:
            return cls.create(guests, tables=tables, sample=True)
        w = cls(new_wedding_id(), guests, preset_hall(), sample=True)
        assignment = sample_plan()
        assert set(assignment) == {g.id for g in guests}, "sample plan is out of date"
        w.plans.append(Plan(1, assignment, optimal=False))
        return w

    @property
    def plan(self) -> Plan:
        return self.plans[-1]

    def guest_names(self) -> dict[str, str]:
        return {g.id: g.name for g in self.guests}

    def coming(self) -> list[Guest]:
        return [g for g in self.guests if g.status == "coming"]

    def save_guest(self, guest: Guest, base_version: int) -> None:
        """Replace one profile and its undirected links as a single version."""
        if base_version != self.plan.version:
            raise StalePlan()
        previous = next((g for g in self.guests if g.id == guest.id), None)
        guests = [guest if g.id == guest.id else g for g in self.guests]
        added = []
        if not previous:
            guests.append(guest)
            added.append(guest.id)

        # Editing only links or display fields cannot change the seating.
        if previous and all(getattr(previous, key) == getattr(guest, key)
                            for key in ("age_group", "mobility_need", "family", "tags")):
            plan = Plan(base_version + 1, self.plan.assignment, optimal=self.plan.optimal,
                        scores=self.plan.scores)
        else:
            before = self.plan.assignment
            result = solve(guests, self.tables, self.rules, before)
            if result.assignment is None:
                raise NoPlan(result.clash)
            plan = Plan(base_version + 1, result.assignment,
                        moves=self._moves(guests, before, result.assignment, [], added),
                        added=added, optimal=result.optimal, scores=result.scores,
                        seconds=result.seconds, minimum_moves=result.minimum_moves)

        for other in guests:
            if other.id in guest.links and guest.id not in other.links:
                other.links.append(guest.id)
            elif other.id not in guest.links and guest.id in other.links:
                other.links.remove(guest.id)
        self.guests = guests
        self.plans.append(plan)

    def reseat(self, new_rules: list[Rule], base_version: int,
               time_limit: float = DEFAULT_TIME_LIMIT, *,
               protected: tuple[str, ...] = (), release: tuple[str, ...] = ()) -> Plan:
        """Apply newly approved rules, starting from the current plan.

        Nothing is saved unless a valid plan is found.
        """
        if base_version != self.plan.version:
            raise StalePlan(f"The plan is now version {self.plan.version}")
        new_rules = [r for r in new_rules if r.status == "approved"]
        departing = {f.lower() for r in new_rules if r.type == "cancel" for f in r.families}
        if any(f.lower() in departing for r in new_rules if r.type == "add" for f in r.families):
            raise ValueError("A family is both cancelling and bringing extras. Choose one request.")
        guests, cancelled, added = apply_roster(self.guests, new_rules)
        attending = {g.id: g.family.lower() for g in guests if g.status == "coming"}
        for r in new_rules:
            if r.type in ("near", "away", "together", "apart") and (
                not set(r.guests) <= attending.keys()
                or any(f.lower() not in attending.values() for f in r.families)
            ):
                raise ValueError("A seating request includes someone who is cancelling. Check the requests.")
        active = {r.id for r in self.rules if r.status == "approved"
                  and r.type in ("near", "away", "together", "apart")}
        if not set(release) <= active:
            raise ValueError("Only active seating rules can be released.")
        all_rules = [replace(r, status="rejected") if r.id in release else r
                     for r in self.rules] + new_rules
        previous = {gid: t for gid, t in self.plan.assignment.items()}

        result: SolveResult = solve(guests, self.tables, all_rules, previous, time_limit,
                                    protected=protected)
        if not result.ok:
            raise NoPlan(result.clash)  # type: ignore[arg-type]

        moves = self._moves(guests, previous, result.assignment, new_rules, added)  # type: ignore[arg-type]
        plan = Plan(self.plan.version + 1, result.assignment, moves,  # type: ignore[arg-type]
                    rules_applied=[r.id for r in new_rules], cancelled=cancelled, added=added,
                    released=list(release), protected=list(protected),
                    optimal=result.optimal, scores=result.scores, seconds=result.seconds, minimum_moves=result.minimum_moves)
        self.guests, self.rules = guests, all_rules
        self.plans.append(plan)
        return plan

    def swap(self, pair: list[str], base_version: int) -> None:
        if base_version != self.plan.version:
            raise StalePlan()
        before = self.plan.assignment
        if len(pair) != 2 or not set(pair) <= before.keys() or before[pair[0]] == before[pair[1]]:
            raise ValueError("Choose two seated guests at different tables.")
        a, b = pair
        after = {**before, a: before[b], b: before[a]}
        clash = check_swap(self.guests, self.tables, self.rules, after, {before[a], before[b]})
        if clash:
            raise NoPlan(clash)
        names = {g.id: g.name for g in self.guests}
        moves = [Move(gid, names[gid], before[gid], after[gid], "Table swap") for gid in pair]
        self.plans.append(Plan(base_version + 1, after, moves, swapped=True, optimal=False))

    def undo_change(self, base_version: int) -> None:
        """Reverse the latest rule batch only. Never roll a version number back."""
        last = self.plan
        if base_version != last.version:
            raise StalePlan()
        if not (last.rules_applied or last.released or last.swapped):
            raise ValueError("Only the most recent seating change can be undone.")
        before = self.plans[-2]
        self.guests = [replace(g, status="coming") if g.id in last.cancelled else g
                       for g in self.guests if g.id not in last.added]
        self.rules = [replace(r, status="approved") if r.id in last.released else r
                      for r in self.rules if r.id not in last.rules_applied]
        self.plans.append(Plan(last.version + 1, before.assignment.copy(),
                               optimal=before.optimal, scores=before.scores.copy()))

    def _moves(self, guests: list[Guest], before: dict[str, int], after: dict[str, int],
               new_rules: list[Rule], added: list[str]) -> list[Move]:
        names = {g.id: g.name for g in guests}
        fam = {g.id: g.family.lower() for g in guests}
        added_fams = {fam[a] for a in added}
        moves = []
        for gid, new_t in after.items():
            old_t = before.get(gid)
            if old_t is None or old_t == new_t:
                continue
            reason = MAKE_SPACE
            for r in new_rules:
                if r.type in ("apart", "together", "near", "away") and (
                        gid in r.guests or fam[gid] in {f.lower() for f in r.families}):
                    reason = plain_sentence(r, names)
                    break
            else:
                if fam[gid] in added_fams and any(
                        after.get(a) == new_t for a in added if fam[a] == fam[gid]):
                    family = next(g.family for g in guests if g.id == gid)
                    reason = f"Moved to sit with the new {family} guests"
            moves.append(Move(gid, names[gid], old_t, new_t, reason))
        return sorted(moves, key=lambda m: (m.reason == MAKE_SPACE, m.to_table, m.name))
