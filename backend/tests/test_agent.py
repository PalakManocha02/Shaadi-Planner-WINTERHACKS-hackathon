"""Bedrock message agent: the model's output is checked before it becomes a draft.

These tests replace the model call, so they need no AWS access. Set
SHAADI_LIVE_BEDROCK=1 to also score the real model on the 40 PRD messages.
"""
import os

import pytest
from botocore.exceptions import ClientError

from shaadi import agent
from shaadi.agent import Reading, Request, read_bedrock
from shaadi.wedding import Wedding


@pytest.fixture(scope="module")
def wedding():
    return Wedding.create_sample()


def model_says(monkeypatch, *requests: Request):
    monkeypatch.setattr(agent, "_ask", lambda text: Reading(requests=list(requests)))


def test_names_are_matched_by_code_so_an_ambiguous_name_is_a_question(monkeypatch, wedding):
    model_says(monkeypatch, Request(source="Riya wants to sit with her college friends",
                                    kind="together", who=["Riya", "her college friends"]))
    r = read_bedrock(wedding, "Riya wants to sit with her college friends")
    d = r["drafts"][0]
    assert r["reader"] == "bedrock"
    assert d["question"].startswith("Which Riya:") and len(d["choices"][0]) == 2
    assert d["choices"][1] == ["t:college"]


def test_words_the_message_doesnt_contain_are_dropped(monkeypatch, wedding):
    # The model added "'s family": that would cancel six Guptas instead of Chachaji.
    model_says(monkeypatch, Request(source="Chachaji nahi aa rahe", kind="cancel",
                                    who=["Chachaji's family"]))
    d = read_bedrock(wedding, "Chachaji nahi aa rahe")["drafts"][0]
    assert d["type"] == "cancel" and d["choices"] == [["g11"]]


def test_an_invented_name_is_an_issue_not_a_rule(monkeypatch, wedding):
    model_says(monkeypatch, Request(source="Cancel uncle", kind="cancel", who=["Ramesh Gupta"]))
    d = read_bedrock(wedding, "Cancel uncle")["drafts"][0]
    assert "issue" in d


def test_a_zone_must_be_in_the_message(monkeypatch, wedding):
    model_says(monkeypatch, Request(source="Masiji ko Mausaji ke paas bithana", kind="near",
                                    who=["Masiji", "Mausaji"], zone="food"))
    d = read_bedrock(wedding, "Masiji ko Mausaji ke paas bithana")["drafts"][0]
    assert d["type"] == "together" and "zone" not in d


def test_the_model_cannot_choose_a_table(monkeypatch, wedding):
    # Even if the model calls it a seating request, a table number is never a rule.
    model_says(monkeypatch, Request(source="Put Riya Kapoor at table 3", kind="near",
                                    who=["Riya Kapoor"], zone="entrance"))
    r = read_bedrock(wedding, "Put Riya Kapoor at table 3")
    assert r["drafts"] == [] and r["not_handled"] and r["no_change"]


def test_bad_output_is_retried_once_then_reported(monkeypatch, wedding):
    calls = []

    def broken(text):
        calls.append(text)
        raise ValueError("not in the rules format")
    monkeypatch.setattr(agent, "_ask", broken)
    r = read_bedrock(wedding, "Nani ko entrance ke paas bithao")
    assert len(calls) == 2 and r["unreadable"] and r["error"].startswith("I couldn't read this message")
    assert r["drafts"] == []


def test_bedrock_outage_falls_back_to_the_phrasebook(monkeypatch, wedding):
    def down(text):
        raise ClientError({"Error": {"Code": "ThrottlingException", "Message": "slow down"}}, "Converse")
    monkeypatch.setattr(agent, "_ask", down)
    r = read_bedrock(wedding, "Nani ko entrance ke paas bithao")
    assert r["reader"] == "phrasebook" and "fallback" in r
    assert r["drafts"][0]["type"] == "near"


@pytest.mark.skipif(os.environ.get("SHAADI_LIVE_BEDROCK") != "1",
                    reason="set SHAADI_LIVE_BEDROCK=1 to call Bedrock")
def test_live_model_meets_the_prd_pass_mark(wedding):
    from shaadi.message_eval import score
    r = score(read_bedrock, wedding)
    assert r["guesses"] == [] and r["passed"] >= 36, [f["text"] for f in r["failures"]]
