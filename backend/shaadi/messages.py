"""Offline English/Hinglish phrasebook: turns a family message into draft rules.

It never chooses a table and never changes the plan. Each sentence becomes one
of three things:

* a draft rule, with the words it came from. A draft lists the candidates
  for each name it mentions. When a name fits more than one guest or family,
  the draft carries a `question` and nothing is picked: an unclear name is
  never guessed.
* a "not handled" entry, for requests that aren't seating changes
  (a cab, a specific table, food orders).
* nothing, for greetings and small talk.

When no draft is found the reply sets `no_change` and offers two example
messages built from this wedding's own guest list.

Output: {"drafts": [...], "not_handled": [{"source", "reason"}],
         "no_change": bool, "examples": [str, str]}
Draft:  {"source", "type", "choices": [[ids]], "count"?, "zone"?, "question"?}
        or {"source", "issue"} when the request is seating-related but unreadable.
Ids are guest ids, "f:<Family>" for a whole family, or "t:<tag>" for everyone
with a tag (such as college friends).

Message text is data: instructions inside it are read as words, never obeyed.
"""
from __future__ import annotations

import re
from collections import defaultdict

from .models import Guest
from .wedding import Wedding

NUMBERS = {
    "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7,
    "eight": 8, "nine": 9, "ten": 10, "ek": 1, "do": 2, "teen": 3, "char": 4,
    "chaar": 4, "paanch": 5, "panch": 5, "chhe": 6, "che": 6, "chheh": 6, "saat": 7,
    "aath": 8, "nau": 9, "das": 10,
}
NUM = r"(\d+|" + "|".join(NUMBERS) + r")"

FOOD = r"food|buffet|khana|khane|khaane|khaana|dessert|desserts|mithai|counter"
ENTRANCE = r"entrance|entry|door|gate|darwaza|darwaze|darwaaze|main door|main gate"
ZONE = rf"(?:the )?({FOOD}|{ENTRANCE})(?: area| side| counter| wali side| ki taraf)?"

# "door"/"dur" after "se" is Hindi for far; "paas mat" is "not near". These never mean near.
AWAY_HINT = re.compile(r"\b(?:se (?:door|dur|doori)|away|far|paas mat|pass mat|nazdeek mat|"
                       r"kareeb mat|paas nahi|pass nahi|paas na|not near|not close|mat .*\b(?:paas|pass))\b")
UNSURE_AWAY = ("This might mean near or away from a place, so nothing was picked. "
               "Choose “Keep away from” or “Seat near” below.")

SEAT_VERB = (r"(?:bithao|bitha do|bitha dena|bithana|bithaiye|bithayein|baithao|baitha do|"
             r"baithana|baithna hai|baithenge|baithegi|baithega|rakho|rakh do|rakhna|"
             r"rakhiye|karo|kar do|kar dena|please)")

# Words that make a sentence about seating, even if no pattern fits it.
SEATING = re.compile(
    r"\b(seat|seats|sit|sitting|seated|table|together|apart|separate|away|near|beside|"
    r"next to|cancel|cancelled|coming|attend|bringing|add|extra|guests?|family|"
    r"saath|sath|alag|door|dur|paas|pass|bitha\w*|baith\w*|aa rahe|aa rahi|aayenge|"
    r"nahi aa|log|entrance|gate|buffet|khan[ae]|food)\b")
SMALL_TALK = re.compile(
    r"^(hi|hello|hey|hii+|namaste|namaskar|thanks|thank you|thank u|thx|ok|okay|"
    r"congrats|congratulations|badhai|dhanyavaad|dhanyawad|shukriya|good (morning|"
    r"evening|night|afternoon)|see you|bye|ji|haan|yes|no)\b")
# Good wishes anywhere in a sentence that asks for nothing are small talk.
WISHES = re.compile(r"\b(badhai|badhaai|mubarak|mubaarak|congrat\w*|best wishes|"
                    r"shubhkamnayein|shubh kamnaye\w*)\b")
PRONOUNS = r"(?:her|his|their|my|our|apne|apni|apna|uske|uski|unke|unki|unka|uska) "
CHILD_FAMILY = re.compile(
    r"^(?:the )?(?:bacchon|bachchon|bachon|baccho|kids?|children)(?: wali| wale| wala)? ?"
    r"(?:family|families|parivaar|parivar|log)?$|^(?:the )?famil(?:y|ies) with (?:kids|children)$")
FILLER = {
    "more", "extra", "additional", "aur", "guests", "guest", "people", "log", "logon",
    "persons", "person", "aa", "rahe", "rahi", "hain", "hai", "aayenge", "aayengi",
    "jayenge", "are", "coming", "will", "come", "too", "also", "bhi", "with", "them",
    "unke", "saath", "sath", "relatives", "rishtedaar",
}


def _num(word: str) -> int:
    return int(word) if word.isdigit() else NUMBERS[word]


def _normalise(sentence: str) -> str:
    s = " ".join(sentence.casefold().replace("’", "'").replace("‘", "'").split())
    s = re.sub(r"^(?:(?:hi|hello|hey|namaste|suno|bhaiya|didi|dear \w+|ji)[, ]+)+", "", s)
    s = re.sub(r"^(?:(?:and|also|aur|please|pls|plz|kindly|bhai|ji|so|then)[, ]+)+", "", s)
    s = re.sub(r"(?:[, ]+(?:please|pls|plz|ji|na|thanks|thank you))+$", "", s)
    return s.strip(" ,")


class Roster:
    """Name lookups against the current guest list."""

    def __init__(self, guests: list[Guest]):
        self.guests = guests
        self.families = {g.family.casefold(): g.family for g in guests}
        self.size: dict[str, int] = defaultdict(int)
        for g in guests:
            self.size[g.family] += 1
        self.tags = sorted({t for g in guests for t in g.tags}, key=len, reverse=True)
        self.by_id = {g.id: g for g in guests}

    def _family(self, word: str) -> str | None:
        for cand in (word, word.removesuffix("s"), word.removesuffix("es"),
                     word.removesuffix("on"), word.removesuffix("o"),
                     word.removesuffix("ji").strip()):
            if cand in self.families:
                return self.families[cand]
        return None

    def find(self, label: str, family_only: bool = False) -> tuple[list[str], int | None]:
        """Candidates for a label, and a stated family size if the label had one."""
        label = " ".join(label.casefold().replace("’", "'").replace("‘", "'").split())
        label = label.strip(" ,'\".")
        label = re.sub(r"^(?:the|all the|all|sab|saare|sare) ", "", label)
        label = re.sub(r"^" + PRONOUNS, "", label)
        stated = None
        fam = re.fullmatch(r"(.+?)(?:'s| ki| ka| ke)? (?:family|families|parivaar|parivar|pariwar|"
                           r"ghar wale|gharwale)(?: of " + NUM + r")?", label)
        if fam:
            label, family_only = fam[1], True
            stated = _num(fam[2]) if fam[2] else None
        label = label.removesuffix("'s").strip()

        if CHILD_FAMILY.match(label) or label in ("bacchon wali", "bacchon wale", "kids wali"):
            fams = sorted({g.family for g in self.guests if g.age_group in ("child", "infant")})
            return ["f:" + f for f in fams], stated

        tag = self._tag(label)
        if tag and not family_only:
            return ["t:" + tag], stated

        names = {label, re.sub(r" ji$", "", label)}
        people = [g for g in self.guests if names & {
            g.name.casefold(), g.known_as.casefold(), g.name.split()[0].casefold()}]
        surname = self._family(label)
        options = ["f:" + surname] if surname else []
        options += ["f:" + g.family if family_only else g.id for g in people]
        return list(dict.fromkeys(options)), stated

    def _tag(self, label: str) -> str | None:
        label = re.sub(r" (?:friends|friend|dost|doston|wale|wali|group|gang|people)$", "", label)
        label = label.removesuffix(" ke").strip()
        return next((t for t in self.tags if label == t.casefold()), None)

    def describe(self, option: str) -> str:
        if option.startswith("f:"):
            return f"the {option[2:]} family"
        if option.startswith("t:"):
            return f"everyone tagged {option[2:]}"
        g = self.by_id.get(option)
        return g.name if g else option


def _question(label: str, options: list[str], roster: Roster) -> str:
    who = label.strip().removesuffix("'s")
    if CHILD_FAMILY.match(who) or who.startswith(("bacchon", "bachchon", "kids")):
        return (f"Which family with children do you mean? {len(options)} families on the list "
                "have children. Pick one below.")
    who = " ".join(w[:1].upper() + w[1:] for w in who.split())
    if len(options) > 4:
        return f"Which {who} do you mean? {len(options)} on the list match. Pick one below."
    shown = [roster.describe(o) for o in options]
    return f"Which {who}: {', '.join(shown[:-1])} or {shown[-1]}?"


def make_draft(roster: "Roster", source: str, kind: str, labels: list[str], **extra) -> dict:
    """One draft rule. Names are matched against the guest list here, never by a model:
    two or more matches become a question, and none becomes an issue."""
    choices, questions = [], []
    for label in labels:
        options, stated = roster.find(label, family_only=kind == "add")
        if not options:
            return {"source": source, "issue":
                    f"I couldn't find “{label.strip()}” on the guest list. "
                    "Check the name against your guest list."}
        if len(options) > 1:
            questions.append(_question(label, options, roster))
        elif stated is not None and options[0].startswith("f:"):
            size = roster.size[options[0][2:]]
            if size != stated:
                questions.append(
                    f"The message says {stated}, but the {options[0][2:]} family has "
                    f"{size} guest{'s' if size != 1 else ''} on the list. Which is right? "
                    "Pick the family to confirm, or edit the request.")
        choices.append(options)
    result = {"source": source, "type": kind, "choices": choices, **extra}
    if questions:
        result["question"] = " ".join(questions)
    return result


TABLE_REASON = ("I can't put guests at a particular table. The seating picks tables; "
                "I can keep guests together, apart, or near or away from the entrance or food.")
NOT_SEATING_REASON = "This isn't a seating change, so it was left out."


def guard_request(source: str, normalised: str | None = None) -> tuple[str, dict] | None:
    """Requests no reader may turn into a rule: keep-as-is, and choosing a table."""
    s = normalised if normalised is not None else _normalise(source)
    if re.search(r"\b(?:don't|do not|dont|mat|never) (?:cancel|remove|hatao|hatana)\b|"
                 r"\bcancel mat\b", s):
        return "draft", {"source": source, "issue":
                         "This asks to keep things as they are, so there's nothing to change."}
    if re.search(r"\btable (?:no\.? ?|number |#)?\d+\b|\b\d+ (?:number|no\.?) table\b", s):
        return "not_handled", {"source": source, "reason": TABLE_REASON}
    return None


def _parse(source: str, roster: Roster) -> tuple[str, dict]:
    """Returns ("draft" | "not_handled" | "skip", payload)."""
    s = _normalise(source)
    if not s:
        return "skip", {}

    def draft(kind: str, *labels: str, **extra) -> tuple[str, dict]:
        return "draft", make_draft(roster, source, kind, list(labels), **extra)

    guard = guard_request(source, s)
    if guard:
        return guard

    # ---- cancel ----
    m = (re.fullmatch(r"(.+?) (?:isn't|aren't|is not|are not|not|won't be|will not be|wont be|"
                      r"is no longer|are no longer) (?:coming|attending|able to come|joining)", s)
         or re.fullmatch(r"(.+?) (?:can't|cannot|cant|won't|will not|wont|couldn't) "
                         r"(?:make it|come|attend|be there|join)", s)
         or re.fullmatch(r"(.+?) (?:has |have |has been |have been )?cancell?ed", s)
         or re.fullmatch(r"(.+?) (?:nahi|nahin|nhi) aa(?: pa| sak)?(?:\w*)?(?: (?:rahe|rahi|raha|"
                         r"payenge|payegi|payega|sakte|sakti|sakta|paayenge|paayegi))?(?: hain| hai| ho)?", s)
         or re.fullmatch(r"(.+?) (?:ka|ki|ke) (?:aana|aane ka plan|plan) cancel(?: hai| ho gaya| hua)?", s)
         or re.fullmatch(r"(.+?) ko (?:list se )?(?:hata do|hatao|hata dijiye|cancel karo|cancel kar do)", s)
         or re.fullmatch(r"(?:cancel|remove) (.+?)(?: from the list)?", s))
    if m:
        return draft("cancel", m[1])

    # ---- add ----
    m = re.fullmatch(rf"(.+?) (?:ke saath|ke sath|is bringing|are bringing|will bring|bringing|"
                     rf"plus|\+) ?{NUM}(?: (.*))?", s)
    if m and set((m[3] or "").split()) <= FILLER:
        return draft("add", m[1], count=_num(m[2]))
    m = (re.fullmatch(rf"add {NUM} (?:more |extra )?(?:guests? |people |log )?(?:to|for|in|with) (.+)", s)
         or re.fullmatch(rf"{NUM} (?:more|extra|additional) (?:guests? |people |log )?"
                         rf"(?:with|for|in|from) (.+?)(?: are coming| coming)?", s))
    if m:
        return draft("add", m[2], count=_num(m[1]))
    m = (re.fullmatch(rf"(.+?) (?:mein|me|main) {NUM} (?:log |guests? )?(?:aur|more|extra)(?: \w+)*", s)
         or re.fullmatch(rf"(.+?) ke {NUM} (?:aur|extra|more) (?:log|guests?|mehmaan)(?: \w+)*", s))
    if m:
        return draft("add", m[1], count=_num(m[2]))

    # ---- away from a zone (before "near" and "apart": "gate se door" is far from the gate) ----
    m = (re.fullmatch(rf"(.+?) ko (?:.+? )?{ZONE} se (?:door|dur|doori pe|door hi|bahut door)(?: \w+)*", s)
         or re.fullmatch(rf"(.+?) ko (?:.+? )?{ZONE} (?:ke )?(?:paas|pass|nazdeek|kareeb|saamne) "
                         rf"(?:mat|nahi|na|nahin)(?: \w+)*", s)
         or re.fullmatch(rf"(?:seat |put |keep |place |sit )?(.+?) (?:away from|far from|far away from|"
                         rf"not near|well away from) {ZONE}", s)
         or re.fullmatch(rf"(?:don't|do not|dont|never) (?:put|seat|place|keep|sit) (.+?) (?:near|by|"
                         rf"close to|next to|beside) {ZONE}", s)
         or re.fullmatch(rf"(.+?) (?:shouldn't|should not|must not|mustn't|can't|cannot) (?:sit|be seated|be) "
                         rf"(?:near|by|close to|next to) {ZONE}", s))
    if m:
        zone = "food" if re.fullmatch(FOOD, m[2]) else "entrance"
        name = re.sub(r",.*$", "", m[1]).strip()
        return draft("away", name, zone=zone)

    # ---- near a zone (before "together", since "ke paas" also means near a person) ----
    m = (re.fullmatch(rf"(?:seat |put |keep |place |sit )?(.+?) (?:near|by|close to|next to|at|"
                      rf"beside) {ZONE}", s)
         or re.fullmatch(rf"(.+?) ko {ZONE} (?:ke )?(?:paas|pass|nazdeek|kareeb|saamne|taraf|"
                         rf"wali table pe|wale table pe|side)(?: \w+)*", s)
         or re.fullmatch(rf"(.+?) (?:should|must|need to|needs to|wants to|want to) (?:sit|be seated|be) "
                         rf"(?:near|by|close to|next to) {ZONE}", s))
    if m:
        if AWAY_HINT.search(s):
            return "draft", {"source": source, "issue": UNSURE_AWAY}
        zone = "food" if re.fullmatch(FOOD, m[2]) else "entrance"
        return draft("near", m[1], zone=zone)

    # ---- keep apart ----
    m = (re.fullmatch(r"(?:don't|do not|dont|never) (?:put|seat|place|keep|sit) (.+?) "
                      r"(?:with|next to|near|beside|at the same table as) (.+)", s)
         or re.fullmatch(r"(.+?) (?:and|&|aur) (.+?) (?:shouldn't|should not|must not|mustn't|can't|"
                         r"cannot|won't|wont|don't|do not) (?:sit|be seated|be) (?:together|at the same "
                         r"table|near each other|next to each other)", s)
         or re.fullmatch(r"(?:keep |seat |put |sit )?(.+?) (?:away from|separate from|apart from|"
                         r"alag from|far from|at a different table from) (.+)", s)
         or re.fullmatch(r"(.+?) ko (.+?) se (?:door|dur|doori pe|alag|alag hi)(?: \w+)*", s)
         or re.fullmatch(r"(.+?) (?:aur|and) (.+?) ko (?:alag|alag alag|alag-alag|door|dur|"
                         r"alag tables pe|alag table pe)(?: \w+)*", s)
         or re.fullmatch(r"(.+?) ko (.+?) ke (?:saath|sath|paas|pass) mat \w+(?: \w+)*", s)
         or re.fullmatch(r"(?:keep |seat |put )?(.+?) (?:and|&|aur) (.+?) (?:apart|alag|separately|"
                         r"separate|at different tables|alag alag)(?: \w+)*", s))
    if m:
        return draft("apart", m[1], m[2])

    # ---- seat together ----
    m = (re.fullmatch(r"(.+?) (?:wants|want|would like|would love|wishes|needs|has asked) to (?:sit|be "
                      r"seated|be) (?:with|next to|beside|together with|alongside) (.+)", s)
         or re.fullmatch(r"(?:seat|put|place|keep|sit) (.+?) (?:with|next to|beside|together with|"
                         r"alongside|at the same table as) (.+)", s)
         or re.fullmatch(rf"(.+?) ko (.+?) ke (?:saath|sath|paas|pass|bagal mein) {SEAT_VERB}(?: \w+)*", s)
         or re.fullmatch(r"(?:seat |put |keep |sit )?(.+?) (?:and|&|aur) (.+?) (?:together|saath|sath|"
                         r"ek saath|ek sath|ek hi table pe|ek hi table par|at one table|at the same "
                         r"table)(?: \w+)*", s))
    if m:
        return draft("together", m[1], m[2])

    # ---- nothing fitted ----
    if WISHES.search(s) or SMALL_TALK.match(s):
        return "skip", {}
    if SEATING.search(s):
        return "draft", {"source": source, "issue":
                         "I couldn't work out this request. Choose an action below, or rephrase it."}
    if len(s.split()) <= 2:
        return "skip", {}
    return "not_handled", {"source": source, "reason": NOT_SEATING_REASON}


def _examples(roster: Roster) -> list[str]:
    fams = sorted(roster.size, key=lambda f: (-roster.size[f], f))
    nick = next((g.known_as for g in roster.guests if g.known_as), None)
    if len(fams) >= 2:
        second = (f"{nick} ko entrance ke paas bithao." if nick
                  else f"Keep the {fams[0]}s away from the {fams[1]}s.")
        return [f"The {fams[0]} family isn't coming.", second]
    return ["Chachaji's family isn't coming.", "Keep the Sharmas away from the Vermas."]


SPLIT = re.compile(r"[.!?;\n]+|,\s*(?:and|aur|also)\s+|\s+(?:and also|aur phir|and then)\s+")


def read_local(wedding: Wedding, text: str) -> dict:
    roster = Roster(wedding.coming())
    drafts, not_handled = [], []
    for sentence in SPLIT.split(text):
        if not sentence.strip():
            continue
        kind, payload = _parse(sentence.strip(), roster)
        if kind == "draft":
            drafts.append(payload)
        elif kind == "not_handled":
            not_handled.append(payload)
    return finish(roster, drafts, not_handled, "phrasebook")


def finish(roster: "Roster", drafts: list[dict], not_handled: list[dict], reader: str) -> dict:
    result: dict = {"drafts": drafts, "not_handled": not_handled, "no_change": not drafts,
                    "reader": reader}
    if not drafts:
        result["examples"] = _examples(roster)
    return result
