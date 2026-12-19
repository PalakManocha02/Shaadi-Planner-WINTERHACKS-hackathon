"""Small, offline English/Hinglish phrasebook. Return choices, never assignments."""
import re

from .wedding import Wedding


def read_local(wedding: Wedding, text: str) -> dict:
    guests = wedding.coming()
    families = {g.family.casefold(): g.family for g in guests}

    def find(label: str, family_only: bool = False) -> list[str]:
        label = label.removeprefix("the ").strip()
        family = re.fullmatch(r"(.+?)(?:'s)? family(?: of \d+)?", label)
        if family:
            label, family_only = family[1], True
        people = [g for g in guests if label in
                  (g.name.casefold(), g.known_as.casefold(), g.name.split()[0].casefold())]
        surname = families.get(label) or (families.get(label[:-1]) if label.endswith("s") else None)
        options = ["f:" + surname] if surname else []
        options += ["f:" + families[g.family.casefold()] if family_only else g.id for g in people]
        return list(dict.fromkeys(options))

    def parse(source: str) -> dict:
        line = " ".join(source.casefold().replace("’", "'").split())
        line = re.sub(r"^(?:and )?(?:please )?", "", line)

        def draft(kind, *labels, **extra):
            choices = [find(label, kind == "add") for label in labels]
            if not all(choices):
                return {"source": source, "issue": "Check the name against your guest list."}
            return {"source": source, "type": kind, "choices": choices, **extra}

        match = re.fullmatch(r"(.+?) (?:isn't|aren't|is not|are not|not) coming|"
                             r"(.+?) (?:can't make it|cancelled|nahi aa (?:rahe|rahi|raha)(?: hain?)?)|"
                             r"cancel (.+)", line)
        if match:
            return draft("cancel", next(group for group in match.groups() if group))
        match = re.fullmatch(r"(.+?) (?:ke saath|is bringing|are bringing|\+) *(\d+) *"
                             r"(?:more|guests?|more guests?|log(?: aur)?(?: aa rahe hain)?)?", line)
        if match:
            return draft("add", match[1], count=int(match[2]))
        match = re.fullmatch(r"add (\d+) (?:more )?(?:guests? )?(?:to|for) (.+)", line)
        if match:
            return draft("add", match[2], count=int(match[1]))
        line = re.sub(r"^(?:keep|seat|sit|put|place) ", "", line)
        match = re.fullmatch(r"(.+?) (?:away from|separate from|alag from) (.+)", line)
        if match:
            return draft("apart", match[1], match[2])
        match = re.fullmatch(r"(.+?) (?:and|&|aur) (.+?) (together|apart|alag|saath)", line)
        if match:
            return draft("together" if match[3] in ("together", "saath") else "apart",
                         match[1], match[2])
        match = re.fullmatch(r"(.+?) (?:near|by|close to) (?:the )?(entrance|door|food|buffet)", line)
        if match:
            return draft("near", match[1], zone="food" if match[2] in ("food", "buffet") else "entrance")
        return {"source": source, "issue": "I couldn't match this request. Add it by hand."}

    return {"drafts": [parse(s.strip()) for s in re.split(r"[.!?;\n]+", text) if s.strip()]}
