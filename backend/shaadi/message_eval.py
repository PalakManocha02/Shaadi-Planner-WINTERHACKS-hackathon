"""Score a message reader against the PRD's 40 test messages.

A case is exactly right when every draft matches in order (type, targets,
count, zone, and whether it asks a question), and the not-handled count and
no-change flag match. A "guess" is any case marked `question` where the
reader picked a single candidate instead of asking: the PRD allows none.

    cd backend && ../.venv/bin/python -m shaadi.message_eval
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Callable

from .wedding import Wedding

CASES = Path(__file__).resolve().parents[1] / "tests" / "data" / "messages_40.json"


def _resolve(target: str, wedding: Wedding) -> set[str]:
    if target == "*families with children":
        return {"f:" + g.family for g in wedding.coming() if g.age_group in ("child", "infant")}
    if target.startswith(("f:", "t:")):
        return {target}
    ids = [g.id for g in wedding.coming() if g.name == target]
    assert len(ids) == 1, f"test names must be unique in the sample: {target}"
    return set(ids)


def _expected(case: dict, wedding: Wedding) -> dict:
    e = case["expect"]
    drafts = []
    for d in e["drafts"]:
        if d.get("issue"):
            drafts.append({"issue": True})
            continue
        drafts.append({
            "type": d["type"],
            "targets": [set().union(*(_resolve(t, wedding) for t in group)) for group in d["targets"]],
            "count": d.get("count"), "zone": d.get("zone"), "question": bool(d.get("question")),
        })
    return {"drafts": drafts, "not_handled": e.get("not_handled", 0),
            "no_change": e.get("no_change", not drafts)}


def _actual(result: dict) -> dict:
    drafts = []
    for d in result.get("drafts", []):
        if "issue" in d:
            drafts.append({"issue": True})
            continue
        drafts.append({
            "type": d["type"], "targets": [set(c) for c in d["choices"]],
            "count": d.get("count") if d["type"] == "add" else None,
            "zone": d.get("zone") if d["type"] in ("near", "away") else None,
            "question": "question" in d,
        })
    return {"drafts": drafts, "not_handled": len(result.get("not_handled", [])),
            "no_change": bool(result.get("no_change"))}


def score(reader: Callable[[Wedding, str], dict], wedding: Wedding | None = None) -> dict:
    wedding = wedding or Wedding.create_sample()
    cases = json.loads(CASES.read_text())["cases"]
    passed, failures, guesses = 0, [], []
    for case in cases:
        want = _expected(case, wedding)
        got = _actual(reader(wedding, case["text"]))
        if got == want:
            passed += 1
        else:
            failures.append({"id": case["id"], "text": case["text"], "want": want, "got": got})
        for w_d, g_d in zip(want["drafts"], got["drafts"]):
            if w_d.get("question") and not g_d.get("question"):
                guesses.append(case["id"])
    hinglish = sum(c["lang"] == "hinglish" for c in cases)
    return {"total": len(cases), "passed": passed, "hinglish": hinglish,
            "failures": failures, "guesses": guesses}


if __name__ == "__main__":
    from .messages import read_local

    r = score(read_local)
    for f in r["failures"]:
        print(f"✗ #{f['id']} {f['text']}\n    want {f['want']}\n    got  {f['got']}")
    print(f"\n{r['passed']}/{r['total']} exactly right · {r['hinglish']} Hinglish · "
          f"{len(r['guesses'])} unclear names guessed (pass mark: 36, and 0 guesses)")
