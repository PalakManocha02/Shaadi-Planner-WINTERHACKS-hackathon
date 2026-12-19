"""PRD message tests: 40 messages with known answers, at least half Hinglish.

Pass mark: 36 of 40 exactly right, and no unclear name ever guessed.
"""
from shaadi.message_eval import score
from shaadi.messages import read_local


def test_phrasebook_meets_the_prd_pass_mark():
    r = score(read_local)
    assert r["total"] == 40 and r["hinglish"] >= 20
    assert r["guesses"] == [], "an unclear name was guessed"
    assert r["passed"] >= 36, [f["text"] for f in r["failures"]]
