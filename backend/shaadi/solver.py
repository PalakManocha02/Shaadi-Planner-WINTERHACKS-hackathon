"""Seating solver (OR-Tools CP-SAT).

Never broken: one table per guest, at most `capacity` guests per table,
mobility needs at a step-free table, and every approved rule.

Preferences in the individual seat model, strongest first:
  1. move the fewest existing guests      (skipped on the first plan)
  2. keep each family at one table        (as few tables as possible)
  3. place elders well     near the entrance, away from the dance floor and speakers
  4. place infants well    away from the dance floor and speakers, stroller space
  5. place children well   near food, away from the hot counter
  6. seat guests who share a tag together

Strict order is achieved with one weighted objective: each level's weight is
larger than the worst possible total of every level below it. Large CSVs
use best-fit packing. Large changes solve for displacement globally before
refining the remaining preferences on the affected tables.
"""
from __future__ import annotations

import time
from collections import Counter, defaultdict
from dataclasses import dataclass, field

from ortools.sat.python import cp_model

from .hall import ZONES
from .models import Guest, Rule, Table

DEFAULT_TIME_LIMIT = 8.0
# Beyond this roster size, a dense guest-by-table preference model can
# exhaust the time limit even before finding a first feasible plan.
DENSE_LIMIT = 150
LEVELS = ("moves", "family_split", "elders", "infants", "children", "tags")


@dataclass
class Clash:
    kind: str  # "seats_short", "step_free_short", "rule", "rules", "timeout"
    message: str
    seats_short: int | None = None
    rule_id: str | None = None
    rule_ids: list[str] = field(default_factory=list)
    # For "away" rules that clash with step-free access: keep the guest seated and warm them instead.
    guest_id: str | None = None
    heater_table: int | None = None


@dataclass
class SolveResult:
    assignment: dict[str, int] | None  # guest id -> table id
    optimal: bool = False
    clash: Clash | None = None
    scores: dict[str, int] = field(default_factory=dict)
    seconds: float = 0.0
    minimum_moves: bool = False

    @property
    def ok(self) -> bool:
        return self.assignment is not None


def _constraint_rules(rules: list[Rule]) -> list[Rule]:
    return [r for r in rules if r.status == "approved" and r.type in ("apart", "together", "near", "away")]


def precheck(guests: list[Guest], tables: list[Table]) -> Clash | None:
    """Seat counts are checked before anything else, and reported as a number."""
    seats = sum(t.capacity for t in tables)
    short = len(guests) - seats
    if short > 0:
        return Clash("seats_short", f"{short} seat{'s' if short > 1 else ''} short",
                     seats_short=short)
    step_free = sum(t.capacity for t in tables if t.step_free)
    needing = sum(1 for g in guests if g.mobility_need)
    short = needing - step_free
    if short > 0:
        return Clash("step_free_short",
                     f"{short} step-free seat{'s' if short > 1 else ''} short",
                     seats_short=short)
    return None


def _oversized_group(guests: list[Guest], tables: list[Table], rules: list[Rule]) -> Clash | None:
    """A "seat together" rule naming more people than the largest table seats."""
    largest = max((t.capacity for t in tables), default=0)
    coming = {g.id for g in guests}
    for r in _constraint_rules(rules):
        if r.type != "together":
            continue
        fams = {f.casefold() for f in r.families}
        members = {g for g in r.guests if g in coming} | {
            g.id for g in guests if g.family.casefold() in fams}
        if len(members) > largest:
            return Clash("rule", f"{len(members)} guests can't share one table: a table seats "
                                 f"{largest}. Take {len(members) - largest} out of this request: "
                                 f"{describe(r, {g.id: g.name for g in guests})}", rule_id=r.id)
    return None


def away_tables(tables: list[Table], zone: str | None) -> set[int]:
    """The two lines of tables nearest the entrance or the food, read from the tables' own flags."""
    flag = "near_food" if zone == "food" else "near_entrance"
    marked = [t for t in tables if getattr(t, flag)]
    if not marked:
        return set()
    if len({t.col for t in marked}) == 1:
        c = marked[0].col
        return {t.id for t in tables if abs(t.col - c) <= 1}
    if len({t.row for t in marked}) == 1:
        r = marked[0].row
        return {t.id for t in tables if abs(t.row - r) <= 1}
    return {t.id for t in marked}


def _members(r: Rule, guests: list[Guest]) -> list[Guest]:
    fams = {f.casefold() for f in r.families}
    return [g for g in guests if g.id in r.guests or g.family.casefold() in fams]


def _away_access(guests: list[Guest], tables: list[Table], rules: list[Rule],
                 previous: dict[str, int] | None = None) -> Clash | None:
    """An "away" rule for someone who needs a step-free table, when every step-free table is in that zone."""
    for r in _constraint_rules(rules):
        if r.type != "away":
            continue
        blocked = away_tables(tables, r.zone)
        if any(t.step_free and t.id not in blocked for t in tables):
            continue
        g = next((g for g in _members(r, guests) if g.mobility_need), None)
        if g is None:
            continue
        where = "entrance" if r.zone != "food" else "food"
        table = (previous or {}).get(g.id)
        tip = (f" Keep {g.name} at Table {table} and add a heater near it instead." if table
               else f" Add a heater near {g.name}'s table instead.")
        return Clash("access_away", f"{g.name} needs a step-free table, and every step-free table "
                                    f"is near the {where}, so this request can't be met.{tip}",
                     rule_id=r.id, guest_id=g.id, heater_table=table)
    return None


class _Model:
    def __init__(self, guests: list[Guest], tables: list[Table], rules: list[Rule],
                 previous: dict[str, int] | None, with_objective: bool = True):
        self.guests, self.tables = guests, tables
        self.rules = _constraint_rules(rules)
        self.previous = previous or {}
        m = self.m = cp_model.CpModel()
        T = [t.id for t in tables]
        self.T = T
        gid = {g.id for g in guests}

        x = self.x = {(g.id, t): m.NewBoolVar(f"x_{g.id}_{t}") for g in guests for t in T}
        for g in guests:
            m.AddExactlyOne(x[g.id, t] for t in T)
            if g.mobility_need:
                for t in tables:
                    if not t.step_free:
                        m.Add(x[g.id, t.id] == 0)
        for t in tables:
            m.Add(sum(x[g.id, t.id] for g in guests) <= t.capacity)

        by_family: dict[str, list[str]] = defaultdict(list)
        for g in guests:
            by_family[g.family.lower()].append(g.id)
        self.by_family = by_family
        self._age = {g.id: g.age_group for g in guests}

        # presence[f, t] is 1 when any member of family f sits at t
        self._presence: dict[tuple[str, int], cp_model.IntVar] = {}

        def presence(key: str, members: list[str], t: int):
            if (key, t) not in self._presence:
                p = m.NewBoolVar(f"p_{key}_{t}")
                for g in members:
                    m.AddImplication(x[g, t], p)
                self._presence[key, t] = p
            return self._presence[key, t]

        # Approved rules, each behind its own switch so a clash can name it.
        self.switch: dict[str, cp_model.IntVar] = {}
        for r in self.rules:
            s = self.switch[r.id] = m.NewBoolVar(f"rule_{r.id}")
            if r.type == "apart":
                groups = [(f"f:{f.lower()}", by_family.get(f.lower(), [])) for f in r.families]
                groups += [(f"g:{g}", [g]) for g in r.guests if g in gid]
                groups = [(k, mem) for k, mem in groups if mem]
                for t in T:
                    ps = [presence(k, mem, t) for k, mem in groups]
                    if len(ps) >= 2:
                        m.Add(sum(ps) <= 1).OnlyEnforceIf(s)
            elif r.type == "together":
                members = [g for g in r.guests if g in gid]
                for f in r.families:
                    members += by_family.get(f.lower(), [])
                for a, b in zip(members, members[1:]):
                    for t in T:
                        m.Add(x[a, t] == x[b, t]).OnlyEnforceIf(s)
            elif r.type == "near":
                zone = ZONES.get(r.zone or "", set())
                members = [g for g in r.guests if g in gid]
                for f in r.families:
                    members += by_family.get(f.lower(), [])
                for g in members:
                    for t in T:
                        if t not in zone:
                            m.Add(x[g, t] == 0).OnlyEnforceIf(s)
            elif r.type == "away":
                blocked = away_tables(tables, r.zone)
                for g in _members(r, guests):
                    for t in blocked:
                        m.Add(x[g.id, t] == 0).OnlyEnforceIf(s)

        if with_objective:
            self._objective(presence)

        # Start from the current plan: it is the plan with zero moves.
        for g in guests:
            p = self.previous.get(g.id)
            if p is not None:
                for t in T:
                    m.AddHint(x[g.id, t], 1 if t == p else 0)

    def _objective(self, presence):
        x, T, tables = self.x, self.T, self.tables
        by_id = {t.id: t for t in tables}
        terms: dict[str, list] = {k: [] for k in LEVELS}
        ub: dict[str, int] = {k: 0 for k in LEVELS}

        for g in self.guests:
            p = self.previous.get(g.id)
            if p is not None and p in by_id:
                terms["moves"].append(1 - x[g.id, p])
                ub["moves"] += 1

        for fam, members in self.by_family.items():
            if len(members) > 1:
                terms["family_split"] += [presence(f"f:{fam}", members, t) for t in T]
                ub["family_split"] += min(len(members), len(T))

        def bad(g: Guest, pred) -> list:
            return [x[g.id, t.id] for t in tables if pred(t)]

        for g in self.guests:
            if g.age_group == "elder":
                terms["elders"] += bad(g, lambda t: not t.near_entrance)
                terms["elders"] += bad(g, lambda t: t.loud)
                ub["elders"] += 2
            elif g.age_group == "infant":
                terms["infants"] += bad(g, lambda t: t.loud)
                terms["infants"] += bad(g, lambda t: not t.stroller_space)
                ub["infants"] += 2
            elif g.age_group == "child":
                terms["children"] += bad(g, lambda t: not t.near_food)
                terms["children"] += bad(g, lambda t: t.near_hot_counter)
                ub["children"] += 2

        # Infants and children sit with a grown-up from their own family.
        grown = {fam: [g for g in members if self._age[g] in ("adult", "elder")]
                 for fam, members in self.by_family.items()}
        for g in self.guests:
            if g.age_group in ("infant", "child") and grown[g.family.lower()]:
                alone = self.m.NewBoolVar(f"alone_{g.id}")
                for t in T:
                    self.m.Add(alone >= x[g.id, t] - sum(x[a, t] for a in grown[g.family.lower()]))
                level = "infants" if g.age_group == "infant" else "children"
                terms[level].append(alone)
                ub[level] += 1

        by_tag: dict[str, list[str]] = defaultdict(list)
        for g in self.guests:
            for tag in g.tags:
                by_tag[tag].append(g.id)
        for tag, members in by_tag.items():
            if len(members) > 1:
                terms["tags"] += [presence(f"t:{tag}", members, t) for t in T]
                ub["tags"] += min(len(members), len(T))

        weight, w = {}, 1
        for level in reversed(LEVELS):
            weight[level] = w
            w *= ub[level] + 1
        self.terms, self.weight = terms, weight
        self.m.Minimize(sum(weight[k] * sum(terms[k]) for k in LEVELS if terms[k]))

    def score(self, solver: cp_model.CpSolver) -> dict[str, int]:
        return {k: int(sum(solver.Value(v) if not isinstance(v, int) else v
                           for v in self.terms[k])) for k in LEVELS}

    def assignment(self, solver: cp_model.CpSolver) -> dict[str, int]:
        return {g.id: next(t for t in self.T if solver.Value(self.x[g.id, t]))
                for g in self.guests}


def _new_solver(seconds: float) -> cp_model.CpSolver:
    s = cp_model.CpSolver()
    s.parameters.max_time_in_seconds = seconds
    s.parameters.num_workers = 8
    s.parameters.random_seed = 7
    return s


def _pack(guests: list[Guest], tables: list[Table]) -> dict[str, int]:
    """First plan for a large CSV without rules. Reserve every access seat
    before filling the remaining space with best-fit family groups.
    """
    free = {t.id: t.capacity for t in tables}
    assignment = {}
    families = defaultdict(list)
    for g in guests:
        families[g.family.lower()].append(g)
    groups = sorted(families.values(), key=len, reverse=True)
    tags = defaultdict(set)
    spare_access = (sum(t.capacity for t in tables if t.step_free)
                    - sum(g.mobility_need for g in guests))
    for access in (True, False):
        for family in groups:
            pending = [g for g in family if g.mobility_need == access and g.id not in assignment]
            # Keep the household together if it fits without consuming a
            # step-free seat needed by another guest.
            if (access and pending and len(family) - len(pending) <= spare_access
                    and any(t.step_free and free[t.id] >= len(family) for t in tables)):
                spare_access -= len(family) - len(pending)
                pending = family[:]
            placed = {assignment[g.id] for g in family if g.id in assignment}
            ages = {g.age_group for g in family}
            shared = {tag for g in family for tag in g.tags}
            while pending:
                def priority(t):
                    return (t.id not in placed, -min(free[t.id], len(pending)),
                            "elder" in ages and not t.near_entrance,
                            bool(ages & {"elder", "infant"}) and t.loud,
                            "infant" in ages and not t.stroller_space,
                            "child" in ages and (not t.near_food or t.near_hot_counter),
                            -len(shared & tags[t.id]), free[t.id], t.id)

                tid = min((t for t in tables if free[t.id] and (not access or t.step_free)),
                          key=priority).id
                chunk, pending = pending[:free[tid]], pending[free[tid]:]
                assignment.update({g.id: tid for g in chunk})
                free[tid] -= len(chunk)
                tags[tid].update(shared)
                placed.add(tid)
    return assignment


def _large_change(guests, tables, rules, previous, protected, time_limit):
    """Find the minimum move count without modelling every guest/table pair.

    Guests without restrictions can stay unless their table overflows. Every
    overflow costs exactly one move, since these guests can fill any vacancy.
    Then optimise individual seats on the affected tables with that bound.
    """
    constraints = _constraint_rules(rules)
    named = {gid for r in constraints for gid in r.guests} | set(protected)
    families = {f.lower() for r in constraints for f in r.families}
    fixed, flexible = [], defaultdict(list)
    for g in guests:
        if g.id in named or g.family.lower() in families or g.mobility_need:
            fixed.append(g)
        else:
            flexible[previous.get(g.id)].append(g)

    model = _Model(fixed, tables, rules, previous, with_objective=False)
    for gid in protected:
        if (gid, previous.get(gid)) not in model.x:
            raise ValueError("A protected guest is missing or cancelling. Release their seat first.")
        model.m.Add(model.x[gid, previous[gid]] == 1)
    model.m.AddAssumptions(list(model.switch.values()))
    cost = [1 - model.x[g.id, previous[g.id]] for g in fixed if g.id in previous]
    disturbed = []
    for t in tables:
        extra = model.m.NewIntVar(0, len(flexible[t.id]), f"displaced_{t.id}")
        model.m.Add(extra >= sum(model.x[g.id, t.id] for g in fixed)
                    + len(flexible[t.id]) - t.capacity)
        cost.append(extra)
        changed = model.m.NewBoolVar(f"changed_{t.id}")
        model.m.Add(extra == 0).OnlyEnforceIf(changed.Not())
        disturbed.append(changed)
    model.m.Minimize((len(tables) + 1) * sum(cost) + sum(disturbed))
    solver = _new_solver(time_limit * .75)
    status = solver.Solve(model.m)
    if status == cp_model.INFEASIBLE:
        if protected:
            return SolveResult(None, clash=_held_clash())
        return SolveResult(None, clash=explain_clash(fixed, tables, rules, model, solver, 1.5))
    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return SolveResult(None, clash=Clash("timeout", "No plan was found in time"))

    plan = model.assignment(solver)
    load = Counter(plan.values())
    pending = []
    vacancies = Counter()
    for t in tables:
        room = t.capacity - load[t.id]
        staying = flexible[t.id][:room]
        plan.update({g.id: t.id for g in staying})
        pending.extend(flexible[t.id][room:])
        vacancies[t.id] = room - len(staying)
    relatives = defaultdict(set)
    for g in guests:
        if g.id in plan:
            relatives[g.family.lower()].add(plan[g.id])
    for g in pending + flexible[None]:
        family = relatives[g.family.lower()]
        tid = max((t for t in vacancies if vacancies[t]), key=lambda t: (t in family, vacancies[t]))
        plan[g.id] = tid
        family.add(tid)
        vacancies[tid] -= 1

    moved = [g for g in guests if previous.get(g.id) != plan[g.id]]
    touched = {plan[g.id] for g in moved} | {previous[g.id] for g in moved if g.id in previous}
    # A feasible arrangement keeps every 'together' group on one side of
    # this boundary. Apart and zone rules can be checked per table.
    if 1 < len(touched) <= 12:
        local = [g for g in guests if plan[g.id] in touched]
        subset = [t for t in tables if t.id in touched]
        locks = tuple(gid for gid in protected if plan[gid] in touched)
        refined = _solve_model(local, subset, rules, previous, time_limit * .25, locks)
        if refined.ok and refined.scores["moves"] <= solver.Value(sum(cost)):
            plan.update(refined.assignment)
    # The first pass can prove the move count, but lower preferences were
    # optimised locally, so do not claim a globally optimal arrangement.
    return SolveResult(plan, minimum_moves=status == cp_model.OPTIMAL,
                       scores={"moves": sum(g.id in previous and previous[g.id] != plan[g.id]
                                            for g in guests)})


def _held_clash():
    return Clash("protected", "No seating fits these rules with the selected seats held. "
                 "Release a seat or change a rule and try again.")


def check_swap(guests: list[Guest], tables: list[Table], rules: list[Rule],
               assignment: dict[str, int], changed: set[int]) -> Clash | None:
    """Both tables keep their headcounts. Check every affected rule with the
    exact proposed seats fixed. A together group started at a single table,
    so it is either entirely within the two tables or entirely outside them.
    """
    people = [g for g in guests if assignment.get(g.id) in changed]
    places = [t for t in tables if t.id in changed]
    accessible = {t.id for t in places if t.step_free}
    for g in people:
        if g.mobility_need and assignment[g.id] not in accessible:
            return Clash("access", f"{g.name} needs a step-free table. Choose a table in column A.")
    model = _Model(people, places, rules, None, with_objective=False)
    for g in people:
        model.m.Add(model.x[g.id, assignment[g.id]] == 1)
    model.m.AddAssumptions(list(model.switch.values()))
    solver = _new_solver(1)
    status = solver.Solve(model.m)
    if status == cp_model.INFEASIBLE:
        core = solver.SufficientAssumptionsForInfeasibility()
        for rule in model.rules:
            if model.switch[rule.id].Index() in core:
                text = describe(rule, {g.id: g.name for g in people})
                return Clash("rule", f"This swap breaks a house rule. {text}", rule_id=rule.id)
    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return Clash("swap", "This swap could not be verified. Choose a different pair.")
    return None


def solve(guests: list[Guest], tables: list[Table], rules: list[Rule],
          previous: dict[str, int] | None = None,
          time_limit: float = DEFAULT_TIME_LIMIT, *,
          protected: tuple[str, ...] = ()) -> SolveResult:
    """Seat the coming guests. `previous` is the current plan, if any."""
    start = time.monotonic()
    guests = [g for g in guests if g.status == "coming"]

    clash = (precheck(guests, tables) or _oversized_group(guests, tables, rules)
             or _away_access(guests, tables, rules, previous))
    if clash:
        return SolveResult(None, clash=clash, seconds=time.monotonic() - start)

    if len(guests) > DENSE_LIMIT and previous:
        result = _large_change(guests, tables, rules, previous, protected, time_limit)
    elif len(guests) > DENSE_LIMIT and not protected and not _constraint_rules(rules):
        result = SolveResult(_pack(guests, tables))
    else:
        result = _solve_model(guests, tables, rules, previous, time_limit, protected)
    result.seconds = time.monotonic() - start
    return result


def _solve_model(guests, tables, rules, previous, time_limit, protected):
    start = time.monotonic()
    model = _Model(guests, tables, rules, previous)
    # Holds apply to this rehearsal only. Never infer a table from the browser.
    for gid in protected:
        table = model.previous.get(gid)
        if (gid, table) not in model.x:
            raise ValueError("A protected guest is missing or cancelling. Release their seat first.")
        model.m.Add(model.x[gid, table] == 1)
    model.m.AddAssumptions(list(model.switch.values()))
    solver = _new_solver(time_limit)
    status = solver.Solve(model.m)
    elapsed = time.monotonic() - start

    if status in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return SolveResult(model.assignment(solver), optimal=status == cp_model.OPTIMAL,
                           scores=model.score(solver), seconds=elapsed)

    if status == cp_model.INFEASIBLE and protected:
        clash = _held_clash()
    elif status == cp_model.INFEASIBLE:
        clash = explain_clash(guests, tables, rules, model, solver,
                              max(1.0, time_limit - elapsed))
    else:
        clash = Clash("timeout", "No plan was found in time")
    return SolveResult(None, clash=clash, seconds=time.monotonic() - start)


def _feasible(guests, tables, rules, seconds: float) -> bool:
    model = _Model(guests, tables, rules, None, with_objective=False)
    for s in model.switch.values():
        model.m.Add(s == 1)
    status = _new_solver(seconds).Solve(model.m)
    return status in (cp_model.OPTIMAL, cp_model.FEASIBLE)


def explain_clash(guests, tables, rules, model: _Model, solver: cp_model.CpSolver,
                  budget: float) -> Clash:
    """Name one approved rule whose removal makes a plan possible."""
    by_var = {v.Index(): rid for rid, v in model.switch.items()}
    core = [by_var[i] for i in solver.SufficientAssumptionsForInfeasibility() if i in by_var]
    order = {r.id: n for n, r in enumerate(rules)}
    # Newest rule first: it is most likely the one the planner just added.
    candidates = sorted(core or list(model.switch), key=lambda rid: -order.get(rid, 0))
    names = {g.id: g.name for g in guests}
    deadline = time.monotonic() + budget
    for rid in candidates:
        left = deadline - time.monotonic()
        if left <= 0.2:
            break
        rest = [r for r in rules if r.id != rid]
        if _feasible(guests, tables, rest, min(left, 2.0)):
            rule = next(r for r in rules if r.id == rid)
            return Clash("rule", f"No plan fits while this rule is on: {describe(rule, names)}",
                         rule_id=rid)
    sentences = [describe(r, names) for r in rules if r.id in core]
    return Clash("rules", "These rules cannot all hold together: " + "; ".join(sentences),
                 rule_ids=core)


def describe(rule: Rule, guest_names: dict[str, str] | None = None) -> str:
    """A rule as a plain sentence."""
    from .rules import plain_sentence
    return plain_sentence(rule, guest_names or {})
