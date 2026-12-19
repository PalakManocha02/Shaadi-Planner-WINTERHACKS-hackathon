"""API calls, independent of any web framework.

`handle(method, path, body, store)` returns (status, json-able dict). The local
dev server and the Lambda handler both call it, so they behave the same.

    POST /weddings                  guest list CSV, or {"sample": true}
    GET  /weddings/{id}             guests, tables, rules and current plan
    POST /weddings/{id}/messages    message text -> draft rules (changes nothing)
    POST /weddings/{id}/plans       approved rules + base version -> new plan or clash
    POST /weddings/{id}/previews    rehearse rules without changing the wedding
    POST /weddings/{id}/apply       commit the exact preview by token
    POST /weddings/{id}/undo        reverse the latest seating change
    POST /weddings/{id}/guests      create or edit a guest, links and seating
"""
from __future__ import annotations

import re
import secrets
import time
from collections import OrderedDict
from dataclasses import asdict
from threading import Lock
from typing import Any, Callable, Protocol

from .guests_csv import parse_guest_csv
from .hall import NEAR_DANCE_FLOOR, build_hall, parse_hall
from .models import AGE_GROUPS, HALL_COLUMNS, HALL_ROWS, MAX_GUESTS, Guest, Rule, Table
from .wedding import Move, NoPlan, Plan, StalePlan, Wedding

RULE_TYPES = {"cancel", "add", "apart", "together", "near"}
MAX_MESSAGE = 1000


class Store(Protocol):
    def get(self, wedding_id: str) -> Wedding | None: ...
    def put(self, wedding: Wedding) -> None: ...
    def preview(self, wedding: Wedding) -> str: ...
    def recall(self, wedding_id: str, token: str) -> Wedding | None: ...


class MemoryStore:
    def __init__(self):
        self._w: dict[str, dict] = {}
        self._previews: OrderedDict[str, tuple[float, dict]] = OrderedDict()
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

    def preview(self, wedding: Wedding) -> str:
        # Cache just the candidate, not another copy of the entire plan history.
        token = secrets.token_urlsafe(24)
        data = public_view(wedding)
        with self._lock:
            self._previews[token] = (time.monotonic() + 1800, data)
            if len(self._previews) > 64:
                self._previews.popitem(last=False)
        return token

    def recall(self, wedding_id: str, token: str) -> Wedding | None:
        with self._lock:
            item = self._previews.get(token)
            if not item or item[0] <= time.monotonic() or item[1]["id"] != wedding_id:
                return None
            data = item[1]
            history = self._w[wedding_id]["plans"]
            if data["plan"]["version"] != history[-1]["version"] + 1:
                raise StalePlan()
        return wedding_from_dict({**data, "plans": [*history, data["plan"]]})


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
        # Weddings saved before the dance floor existed get it from the preset hall.
        tables=[Table(**{"near_dance_floor": len(d["tables"]) == HALL_ROWS * HALL_COLUMNS
                         and t["id"] in NEAR_DANCE_FLOOR, **t}) for t in d["tables"]],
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
        "previous_assignment": w.plans[-2].assignment.copy()
        if w.plan.rules_applied or w.plan.released or w.plan.swapped else None,
    }


# ---- handlers ----------------------------------------------------------------

def _err(status: int, message: str, **extra) -> tuple[int, dict]:
    return status, {"error": message, **extra}


def create_wedding(body: dict, store: Store) -> tuple[int, dict]:
    tables = None
    if body.get("hall") is not None:
        spec, reason = parse_hall(body["hall"])
        if reason:
            return _err(400, reason)
        tables = build_hall(spec)
    if body.get("sample"):
        try:
            w = Wedding.create_sample(tables)
        except NoPlan as e:
            return _err(422, e.clash.message, clash=asdict(e.clash))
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
        w = Wedding.create(parsed.guests, tables=tables)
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


def _ids(values: Any, key: str) -> list[str]:
    if not isinstance(values, list) or not all(isinstance(s, str) and s.strip() for s in values):
        raise ValueError(f"Check the list of {key}.")
    return list(dict.fromkeys(s.strip() for s in values))


def _rule_from_client(d: Any, n: int, w: Wedding) -> Rule:
    if not isinstance(d, dict) or not isinstance(d.get("type"), str) or d["type"] not in RULE_TYPES:
        raise ValueError("Each rule needs a type: cancel, add, apart, together or near.")
    count = d.get("count")
    if count is not None and (type(count) is not int or not 0 < count <= MAX_GUESTS):
        raise ValueError(f"A rule's count must be a whole number from 1 to {MAX_GUESTS}.")
    if d["type"] == "near" and d.get("zone") not in ("entrance", "food"):
        raise ValueError("A near rule's zone must be entrance or food.")

    guests = _ids(d.get("guests", []), "guests")
    families = _ids(d.get("families", []), "families")
    names = d.get("names", [])
    if not isinstance(names, list) or not all(isinstance(s, str) for s in names):
        raise ValueError("Check the guest names.")
    if d["type"] == "add":
        size = count or len(names)
        if len(families) != 1 or guests or not 1 <= size <= MAX_GUESTS or len(names) > size:
            raise ValueError("Choose one family and a valid number of new guests.")
    else:
        active = {g.id: g.family.lower() for g in w.coming()}
        fams = {f.lower() for f in families}
        if not (guests or families) or not set(guests) <= active.keys() or not fams <= set(active.values()):
            raise ValueError("Choose guests or families from this wedding.")
        if d["type"] == "apart" and (len(guests) + len(fams) < 2 or len(fams) != len(families)
                                    or any(active[g] in fams for g in guests)):
            raise ValueError("Choose two distinct guests or families to keep apart.")
    return Rule(id=f"r{n}", type=d["type"], guests=guests, families=families,
                zone=d.get("zone"), count=count, names=names,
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


def make_plan(w: Wedding, body: dict, store: Store, action: str) -> tuple[int, dict]:
    base = body.get("base_version")
    if type(base) is not int:
        return _err(400, "base_version is required.")
    try:
        if base != w.plan.version:
            raise StalePlan()
        if action == "guests":
            w.save_guest(_profile(w, body.get("guest")), base)
        elif action == "undo":
            w.undo_change(base)
        elif action == "previews" and "swap" in body:
            if set(body) - {"base_version", "swap"}:
                raise ValueError("Preview a table swap separately from other changes.")
            w.swap(_ids(body["swap"], "guests"), base)
            return 200, {"token": store.preview(w), "wedding": public_view(w)}
        elif action == "apply":
            token = body.get("token")
            candidate = store.recall(w.id, token) if isinstance(token, str) else None
            if not candidate:
                return _err(410, "This preview expired. Preview the changes again.")
            if candidate.plan.version != base + 1:
                raise StalePlan()
            w = candidate
        else:
            raw = body.get("rules")
            protected = tuple(_ids(body.get("protected", []), "protected guests"))
            release = tuple(_ids(body.get("release", []), "released rules"))
            if not isinstance(raw, list) or not (raw or release):
                return _err(400, "Approve at least one rule first.")
            if len(raw) > 150:
                return _err(400, "Rehearse up to 150 changes at a time.")
            rules = [_rule_from_client(r, len(w.rules) + i + 1, w) for i, r in enumerate(raw)]
            w.reseat(rules, base, protected=protected, release=release)
            if action == "previews":
                return 200, {"token": store.preview(w), "wedding": public_view(w)}
        store.put(w)
    except ValueError as e:
        return _err(400, str(e))
    except StalePlan:
        return _err(409, "The seating changed since this page loaded. Nothing was changed. "
                         "Reload to see the latest plan.", version=store.get(w.id).plan.version)
    except NoPlan as e:
        return _err(422, e.clash.message, clash=asdict(e.clash))
    return 200, public_view(w)


ROUTE = re.compile(r"^/(?:api/)?weddings(?:/([A-Za-z0-9_-]{10,64})(?:/(messages|plans|guests|previews|apply|undo))?)?/?$")


def preview_hall(body: dict) -> tuple[int, dict]:
    spec, reason = parse_hall(body.get("hall"))
    if reason:
        return _err(400, reason)
    tables = build_hall(spec)
    return 200, {"tables": [t.to_dict() for t in tables], "seats": sum(t.capacity for t in tables)}


def read_hall(body: dict, hall_reader: Callable | None) -> tuple[int, dict]:
    from .hall_agent import decode_photos
    photos, reason = decode_photos(body.get("photos"))
    if reason:
        return _err(400, reason)
    if hall_reader is None:
        return _err(503, "Reading photos needs AWS Bedrock. Describe the hall below instead.")
    result = hall_reader(photos)
    if "error" in result:
        return _err(503, result["error"])
    return 200, result


HALL_ROUTE = re.compile(r"^/(?:api/)?halls/(preview|read)/?$")


def handle(method: str, path: str, body: dict | None, store: Store,
           reader: Callable | None = None, hall_reader: Callable | None = None) -> tuple[int, dict]:
    hall = HALL_ROUTE.match(path)
    if hall:
        if method != "POST":
            return _err(405, "Method not allowed.")
        return preview_hall(body or {}) if hall.group(1) == "preview" else read_hall(body or {}, hall_reader)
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
    if sub in ("plans", "guests", "previews", "apply", "undo") and method == "POST":
        return make_plan(w, body, store, sub)
    return _err(405, "Method not allowed.")
