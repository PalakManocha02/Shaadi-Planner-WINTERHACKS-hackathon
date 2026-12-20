"""Rules as plain sentences, and the roster changes made by cancel and add."""
from __future__ import annotations

import copy

from .models import Guest, Rule

ZONE_WORDS = {"entrance": "near the entrance", "food": "near the food"}
AWAY_WORDS = {"entrance": "away from the entrance", "food": "away from the food"}


def _names(ids: list[str], guest_names: dict[str, str]) -> list[str]:
    return [guest_names.get(i, i) for i in ids]


def _join(items: list[str]) -> str:
    if len(items) <= 1:
        return "".join(items)
    return ", ".join(items[:-1]) + " and " + items[-1]


def plain_sentence(rule: Rule, guest_names: dict[str, str]) -> str:
    who = _join(_names(rule.guests, guest_names) + [f"the {f} family" for f in rule.families])
    if rule.type == "cancel":
        return f"Cancel {who}" if who else "Cancel guests"
    if rule.type == "add":
        n = rule.count or len(rule.names)
        named = f" ({_join(rule.names)})" if rule.names else ""
        fam = rule.families[0] if rule.families else "?"
        return f"Add {n} guest{'s' if n != 1 else ''} to the {fam} family{named}"
    if rule.type == "apart":
        if rule.families and not rule.guests:
            return f"Keep {_join(rule.families)} families at different tables"
        return f"Keep {who} at different tables"
    if rule.type == "together":
        return f"Seat {who} at one table"
    if rule.type == "near":
        return f"Seat {who} {ZONE_WORDS.get(rule.zone or '', 'in ' + str(rule.zone))}"
    if rule.type == "away":
        return f"Keep {who} {AWAY_WORDS.get(rule.zone or '', 'away from ' + str(rule.zone))}"
    return f"Unknown rule {rule.type}"


def apply_roster(guests: list[Guest], rules: list[Rule]) -> tuple[list[Guest], list[str], list[str]]:
    """Apply approved cancel and add rules. Returns (guests, cancelled ids, added ids)."""
    guests = copy.deepcopy(guests)
    by_id = {g.id: g for g in guests}
    cancelled, added = [], []
    next_n = max((int(g.id[1:]) for g in guests if g.id[1:].isdigit()), default=0) + 1

    for r in rules:
        if r.status != "approved":
            continue
        if r.type == "cancel":
            targets = set(r.guests)
            fams = {f.lower() for f in r.families}
            for g in guests:
                if g.status == "coming" and (g.id in targets or g.family.lower() in fams):
                    g.status = "cancelled"
                    cancelled.append(g.id)
        elif r.type == "add":
            fam_in = r.families[0] if r.families else "Guest"
            existing = [g for g in guests if g.family.lower() == fam_in.lower()]
            family = existing[0].family if existing else fam_in
            side = existing[0].side if existing else ""
            count = r.count if r.count is not None else len(r.names)
            unnamed = sum(1 for g in guests if g.name.startswith(f"{family} guest "))
            for k in range(count):
                if k < len(r.names) and r.names[k].strip():
                    name = r.names[k].strip()
                else:
                    unnamed += 1
                    name = f"{family} guest {unnamed}"
                g = Guest(id=f"g{next_n}", name=name, family=family, side=side)
                next_n += 1
                guests.append(g)
                by_id[g.id] = g
                added.append(g.id)
    return guests, cancelled, added
