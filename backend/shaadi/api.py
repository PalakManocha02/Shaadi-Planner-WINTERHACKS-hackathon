"""API calls, independent of any web framework.

`handle(method, path, body, store)` returns (status, json-able dict). The local
dev server and the Lambda handler both call it, so they behave the same.

    POST /weddings                  guest list CSV, or {"sample": true}
    GET  /weddings/{id}             guests, tables, rules and current plan
    POST /weddings/{id}/messages    message text -> draft rules (changes nothing)
    POST /weddings/{id}/plans       approved rules + base version -> new plan or clash
    POST /weddings/{id}/guests      create or edit a guest, links and seating
"""
from __future__ import annotations

import re
from dataclasses import asdict
from threading import Lock
from typing import Any, Callable, Protocol

from .guests_csv import parse_guest_csv
from .models import AGE_GROUPS, Guest, Rule, Table
from .wedding import Move, NoPlan, Plan, StalePlan, Wedding

RULE_TYPES = {"cancel", "add", "apart", "together", "near"}
MAX_MESSAGE = 1000


class Store(Protocol):
    def get(self, wedding_id: str) -> Wedding | None: ...
    def put(self, wedding: Wedding) -> None: ...


class MemoryStore:
    def __init__(self):
        self._w: dict[str, dict] = {}
        self._lock = Lock()

    def get(self, wedding_id: str) -> Wedding | None:
        d = self._w.get(wedding_id)
        return wedding_from_dict(d) if d else None

    def put(self, wedding: Wedding) -> None:
        data = wedding_to_dict(wedding)
        with self._lock:
            current = self._w.get(wedding.id)
            if current and current["plans"][-1]["version"] >= wedding.plan.version:
                raise StalePlan()
            self._w[wedding.id] = data


# ---- (de)serialisation -------------------------------------------------------

def plan_to_dict(p: Plan) -> dict:
    d = asdict(p)
    d["label"] = p.label
    return d


def wedding_to_dict(w: Wedding) -> dict:
    return {
        "id": w.id,
        "sample": w.sample,
        "guests": [g.to_dict() for g in w.guests],
        "tables": [t.to_dict() for t in w.tables],
        "rules": [r.to_dict() for r in w.rules],
        "plans": [plan_to_dict(p) for p in w.plans],
    }


def wedding_from_dict(d: dict) -> Wedding:
    plans = []
    for p in d["plans"]:
        p = {k: v for k, v in p.items() if k != "label"}
        p["moves"] = [Move(**m) for m in p["moves"]]
        p["assignment"] = {k: int(v) for k, v in p["assignment"].items()}
        plans.append(Plan(**p))
    return Wedding(
        id=d["id"],
        sample=d.get("sample", False),
        guests=[Guest(**{**g, "links": list(g.get("links", []))}) for g in d["guests"]],
        tables=[Table(**t) for t in d["tables"]],
        rules=[Rule(**r) for r in d["rules"]],
        plans=plans,
    )


def public_view(w: Wedding) -> dict:
    """What the browser needs: the current plan only, not the whole history."""
    return {
        "id": w.id,
        "sample": w.sample,
        "guests": [g.to_dict() for g in w.guests],
        "tables": [t.to_dict() for t in w.tables],
        "rules": [r.to_dict() for r in w.rules],
        "plan": plan_to_dict(w.plan),
    }


# ---- handlers ----------------------------------------------------------------

def _err(status: int, message: str, **extra) -> tuple[int, dict]:
    return status, {"error": message, **extra}


def create_wedding(body: dict, store: Store) -> tuple[int, dict]:
    if body.get("sample"):
        w = Wedding.create_sample()
        store.put(w)
        return 201, {**public_view(w), "warnings": []}

    text = body.get("csv")
    if not isinstance(text, str) or not text.strip():
        return _err(400, "Choose a guest list file, or open the sample wedding.")
    parsed = parse_guest_csv(text)
    if parsed.too_many:
        return _err(400, parsed.too_many, too_many=True)
    if parsed.errors:
        return _err(400, "Some rows need fixing before the list can load. Nothing was loaded.",
                    rows=[{"line": e.line, "reason": e.reason} for e in parsed.errors])
    try:
        w = Wedding.create(parsed.guests)
    except NoPlan as e:
        return _err(422, e.clash.message, clash=asdict(e.clash))
    store.put(w)
    return 201, {**public_view(w), "warnings": parsed.duplicates}


def read_message(w: Wedding, body: dict, reader: Callable | None) -> tuple[int, dict]:
    text = body.get("text")
    if not isinstance(text, str) or not text.strip():
        return _err(400, "Paste a message first.")
    if len(text) > MAX_MESSAGE:
        return _err(400, f"Messages can be up to {MAX_MESSAGE} characters. "
                         f"This one has {len(text)}.")
    if reader is None:
        return _err(503, "Nothing was changed. The message reader isn't available. Try again.")
    try:
        return 200, reader(w, text)
    except Exception:  # model or network failure: the planner keeps their message
        return _err(503, "Nothing was changed. Try again.")


def _rule_from_client(d: Any, n: int) -> Rule:
    if not isinstance(d, dict) or d.get("type") not in RULE_TYPES:
        raise ValueError("Each rule needs a type: cancel, add, apart, together or near.")
    count = d.get("count")
    if count is not None and (not isinstance(count, int) or not 0 < count <= 150):
        raise ValueError("A rule's count must be a whole number from 1 to 150.")
    if d["type"] == "near" and d.get("zone") not in ("entrance", "food"):
        raise ValueError("A near rule's zone must be entrance or food.")

    def strs(key: str) -> list[str]:
        v = d.get(key) or []
        if not isinstance(v, list) or not all(isinstance(s, str) for s in v):
            raise ValueError(f"A rule's {key} must be a list of text.")
        return v

    return Rule(id=f"r{n}", type=d["type"], guests=strs("guests"), families=strs("families"),
                zone=d.get("zone"), count=count, names=strs("names"),
                source=str(d.get("source", ""))[:300], status="approved")


def _profile(w: Wedding, data: Any) -> Guest:
    if not isinstance(data, dict):
        raise ValueError("Enter a guest profile.")
    active = {g.id for g in w.coming()}
    gid = data.get("id")
    if gid is None:
        gid = f"g{len(w.guests) + 1}"
    elif not isinstance(gid, str) or gid not in active:
        raise ValueError("That guest is no longer on the list.")

    def text(key: str, default: str = "") -> str:
        value = data.get(key, default)
        if not isinstance(value, str):
            raise ValueError(f"Check the {key} field.")
        return value.strip()

    def strings(key: str) -> list[str]:
        values = data.get(key, [])
        if not isinstance(values, list) or not all(isinstance(x, str) for x in values):
            raise ValueError(f"Check the {key} field.")
        return list(dict.fromkeys(values))

    links = strings("links")
    if not set(links) <= active - {gid}:
        raise ValueError("Choose other guests from this wedding to link.")
    if not text("name") or not text("family"):
        raise ValueError("Enter a name and a family.")
    age, mobility = text("age_group", "adult"), data.get("mobility_need", False)
    if age not in AGE_GROUPS or not isinstance(mobility, bool):
        raise ValueError("Check the age group and access needs.")
    tags = list(dict.fromkeys(t.strip().lower() for t in strings("tags") if t.strip()))
    return Guest(id=gid, name=text("name"), family=text("family"), side=text("side"),
                 known_as=text("known_as"), age_group=age, mobility_need=mobility,
                 tags=tags, links=links, group=text("group"), notes=text("notes"))


def make_plan(w: Wedding, body: dict, store: Store, *, profile: bool = False) -> tuple[int, dict]:
    base = body.get("base_version")
    if not isinstance(base, int):
        return _err(400, "base_version is required.")
    try:
        if profile:
            w.save_guest(_profile(w, body.get("guest")), base)
        else:
            raw = body.get("rules")
            if not isinstance(raw, list) or not raw:
                return _err(400, "Approve at least one rule first.")
            rules = [_rule_from_client(r, len(w.rules) + i + 1) for i, r in enumerate(raw)]
            w.reseat(rules, base)
        store.put(w)
    except ValueError as e:
        return _err(400, str(e))
    except StalePlan:
        return _err(409, "The seating changed since this page loaded. Nothing was changed. "
                         "Reload to see the latest plan.", version=store.get(w.id).plan.version)
    except NoPlan as e:
        return _err(422, e.clash.message, clash=asdict(e.clash))
    return 200, public_view(w)


ROUTE = re.compile(r"^/(?:api/)?weddings(?:/([A-Za-z0-9_-]{10,64})(?:/(messages|plans|guests))?)?/?$")


def handle(method: str, path: str, body: dict | None, store: Store,
           reader: Callable | None = None) -> tuple[int, dict]:
    m = ROUTE.match(path)
    if not m:
        return _err(404, "Not found.")
    wid, sub = m.groups()
    body = body or {}
    if wid is None:
        return create_wedding(body, store) if method == "POST" else _err(405, "Method not allowed.")
    w = store.get(wid)
    if w is None:
        return _err(404, "This wedding wasn't found. Check the link or open a new wedding.")
    if sub is None and method == "GET":
        return 200, public_view(w)
    if sub == "messages" and method == "POST":
        return read_message(w, body, reader)
    if sub in ("plans", "guests") and method == "POST":
        return make_plan(w, body, store, profile=sub == "guests")
    return _err(405, "Method not allowed.")
