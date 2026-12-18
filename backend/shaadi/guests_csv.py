"""F1 Guest list upload: parse and check a guest list CSV.

Nothing loads while any row is bad: the caller gets every bad row, by line
number, with the reason.
"""
from __future__ import annotations

import csv
import io
from dataclasses import dataclass, field

from .models import AGE_GROUPS, MAX_GUESTS, Guest

COLUMNS = ["name", "known_as", "family", "side", "age_group", "mobility_need", "tags"]
REQUIRED = ("name", "family")
TEMPLATE = (
    "name,known_as,family,side,age_group,mobility_need,tags\n"
    "Kamla Sharma,Nani,Sharma,bride,elder,yes,\n"
    "Riya Sharma,,Sharma,bride,adult,no,college\n"
    "Aarav Sharma,,Sharma,bride,child,no,\n"
    "Ramesh Gupta,Chachaji,Gupta,groom,adult,no,\n"
)

YES = {"yes", "y", "true", "1", "haan", "ha"}
NO = {"no", "n", "false", "0", "nahi", ""}


@dataclass
class RowError:
    line: int
    reason: str


@dataclass
class ParseResult:
    guests: list[Guest] = field(default_factory=list)
    errors: list[RowError] = field(default_factory=list)
    duplicates: list[str] = field(default_factory=list)  # warnings, not errors
    too_many: str | None = None

    @property
    def ok(self) -> bool:
        return not self.errors and self.too_many is None


def parse_guest_csv(text: str) -> ParseResult:
    result = ParseResult()
    text = text.lstrip("﻿")
    reader = csv.reader(io.StringIO(text))
    try:
        header = next(reader)
    except StopIteration:
        result.errors.append(RowError(1, "The file is empty"))
        return result

    header = [h.strip().lower() for h in header]
    missing = [c for c in REQUIRED if c not in header]
    if missing:
        result.errors.append(
            RowError(1, f"The header needs the column{'s' if len(missing) > 1 else ''} "
                        f"{' and '.join(missing)}")
        )
        return result
    col = {name: header.index(name) for name in [*COLUMNS, "group", "notes"] if name in header}

    def cell(row: list[str], name: str) -> str:
        i = col.get(name)
        return row[i].strip() if i is not None and i < len(row) else ""

    rows: list[tuple[int, list[str]]] = []
    for row in reader:
        line = reader.line_num
        if not any(c.strip() for c in row):
            continue
        rows.append((line, row))

    if len(rows) > MAX_GUESTS:
        result.too_many = (
            f"This list has {len(rows)} guests. The limit is {MAX_GUESTS}."
        )
        return result

    seen: dict[tuple[str, str], int] = {}
    for line, row in rows:
        reasons = []
        name, family = cell(row, "name"), cell(row, "family")
        if not name:
            reasons.append("name is missing")
        if not family:
            reasons.append("family is missing")

        age = cell(row, "age_group").lower() or "adult"
        if age not in AGE_GROUPS:
            reasons.append(
                f"age group “{cell(row, 'age_group')}” must be infant, child, adult or elder"
            )

        mob_raw = cell(row, "mobility_need").lower()
        if mob_raw not in YES | NO:
            reasons.append(f"mobility need “{cell(row, 'mobility_need')}” must be yes or no")

        if reasons:
            result.errors.append(RowError(line, "; ".join(reasons).capitalize()))
            continue

        tags = [t.strip().lower() for t in cell(row, "tags").replace("|", ";").split(";")
                if t.strip()]
        guest = Guest(
            id=f"g{len(result.guests) + 1}",
            name=name,
            family=family,
            known_as=cell(row, "known_as"),
            side=cell(row, "side").lower(),
            age_group=age,  # type: ignore[arg-type]
            mobility_need=mob_raw in YES,
            tags=list(dict.fromkeys(tags)),
            group=cell(row, "group"),
            notes=cell(row, "notes"),
        )
        key = (name.lower(), family.lower())
        if key in seen:
            result.duplicates.append(
                f"Line {line}: {name} ({family}) may be a duplicate of line {seen[key]}"
            )
        else:
            seen[key] = line
        result.guests.append(guest)

    if result.errors:
        result.guests = []
    return result
