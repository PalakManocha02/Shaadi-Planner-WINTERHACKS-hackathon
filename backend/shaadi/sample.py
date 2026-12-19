"""The sample wedding: 400 fictional guests at 40 tables.

Built for the main scenario: Chachaji's family of 6 (the Guptas) can cancel,
the Mehras can bring 5 more, and the Sharmas and Vermas can be kept apart.
Two guests are called Riya, so "Riya" alone is ambiguous.

Every name here is invented.
"""
from __future__ import annotations

import json
from pathlib import Path

from .guests_csv import COLUMNS
from .models import Guest

# family, side, then members as "name|known_as|age|mobility|tags"
# age: e=elder, a=adult, c=child, i=infant; mobility: y or blank
FAMILIES: list[tuple[str, str, list[str]]] = [
    ("Sharma", "bride", ["Kamla|Nani|e|y|", "Suresh||a||", "Neeta||a||",
                         "Riya||a||college", "Aarav||c||"]),
    ("Verma", "groom", ["Shanti|Dadi|e|y|", "Rajiv||a||", "Pooja||a||",
                        "Ishaan||c||", "Myra||i||"]),
    ("Gupta", "groom", ["Ramesh|Chachaji|a||", "Sunita|Chachiji|a||", "Rohit||a||",
                        "Kavya||a||", "Vivaan||c||", "Kiara||i||"]),
    ("Mehra", "bride", ["Anil|Mehra ji|a||", "Rekha||a||", "Kunal||a||", "Tanya||a||"]),
    ("Kapoor", "bride", ["Om Prakash|Bade Papa|e||", "Savitri|Badi Mummy|e||",
                         "Vikram||a||", "Anjali||a||", "Riya||a||college",
                         "Arjun||a||", "Diya||c||", "Reyansh||c||"]),
    ("Malhotra", "groom", ["Harish||e||", "Kusum||e||", "Sanjay||a||", "Meena||a||",
                           "Nikhil||a||", "Priya||a||", "Aditi||a||", "Varun||a||",
                           "Kabir||c||", "Anaya||c||"]),
    ("Agarwal", "bride", ["Ramprasad|Dadaji|e|y|", "Kamini|Dadiji|e||", "Mahesh||a||",
                          "Sarita||a||", "Dinesh||a||", "Lata||a||", "Akash||a||",
                          "Sneha||a||", "Mohit||a||", "Yash||c||", "Pari||c||",
                          "Avni||i||"]),
    ("Singh", "groom", ["Gurpreet|Bauji|e||", "Harjeet||a||", "Simran||a||",
                        "Manpreet||a||", "Jasleen||a||", "Tejinder||a||",
                        "Baljeet||a||", "Arjan||c||", "Noor||c||"]),
    ("Khanna", "bride", ["Prem|Nanaji|e||", "Usha||a||", "Rakesh||a||", "Shalini||a||",
                         "Karan||a||", "Ira||c||", "Vihaan||i||"]),
    ("Bansal", "groom", ["Girish||e||", "Mamta||a||", "Alok||a||", "Ritu||a||",
                         "Gaurav||a||", "Shreya||a||", "Ansh||c||", "Navya||c||"]),
    ("Chopra", "bride", ["Deepak|Mamaji|a||", "Nisha|Mamiji|a||", "Sahil||a||",
                         "Tara||a||", "Rudra||c||", "Inaya||i||"]),
    ("Iyer", "groom", ["Lakshmi|Paati|e||", "Venkat||a||", "Padma||a||",
                       "Arvind||a||", "Divya||a||", "Aadhya||c||"]),
    ("Reddy", "groom", ["Srinivas||a||", "Kavitha||a||", "Pranav||a||",
                        "Sahana||a||", "Advik||c||"]),
    ("Joshi", "bride", ["Madhav|Fufaji|a||", "Sudha|Bua|a||", "Nitin||a||",
                        "Pallavi||a||", "Omkar||a||", "Siya||c||", "Ved||c||"]),
    ("Patel", "groom", ["Hasmukh||e||", "Jaya||e||", "Bhavesh||a||", "Hetal||a||",
                        "Chirag||a||", "Krupa||a||", "Dhruv||c||", "Riddhi||c||"]),
    ("Bhatia", "bride", ["Ashok||a||", "Kiran||a||", "Mansi||a||",
                         "Raghav||a||", "Aryan||a||", "Zara||c||"]),
    ("Saxena", "groom", ["Alka|Masiji|a||", "Pankaj|Mausaji|a||", "Ritika||a||",
                         "Shaurya||a||", "Avyaan||c||"]),
    ("Tiwari", "bride", ["Shyam||e||", "Geeta||e||", "Manoj||a||", "Rashmi||a||",
                         "Abhay||a||", "Khushi||a||", "Atharv||c||"]),
    ("Menon", "groom", ["Suresh||a||", "Latha||a||", "Arjun||a||", "Gauri||a||"]),
    ("Das", "bride", ["Subrata||a||", "Mitali||a||", "Ankit||a||", "Rupa||a||"]),
    # Riya's college friends, each their own family
    ("Rao", "bride", ["Ananya||a||college"]),
    ("Sethi", "bride", ["Kabir||a||college"]),
    ("Khan", "bride", ["Zoya||a||college"]),
    ("Desai", "bride", ["Rohan||a||college"]),
    ("Gill", "bride", ["Meher||a||college"]),
    ("Nair", "bride", ["Dev||a||college"]),
    ("Thomas", "bride", ["Sara||a||college"]),
    ("Kohli", "bride", ["Aman||a||college"]),
]

AGE = {"e": "elder", "a": "adult", "c": "child", "i": "infant"}

# Out-of-town families from Chennai and Lucknow, seated in pairs. Rotate through
# given names so that relatives and their tablemates have distinct full names.
VISITORS = [
    ("Chennai", "groom",
     "Krishnan Pillai Anand Bala Subramaniam Gopal Prasad Kumar Rajan Raoji "
     "Raman Shankar Sundar Prakash Mani Murthy Vasan Naidu Babu Sinha "
     "Nath Dutta Pai Dasgupta Rangan",
     "Veda Sohan Tejas Amala Siddharth Lavanya Naveen Sita Rishi Leela "
     "Akhil Swati Shreya Jatin Lakshya Meera Surya Radha Arun Uma "
     "Parth Charu Vijay Devika Deepa"),
    ("Lucknow", "bride",
     "Srivastava Tandon Rastogi Khare Nigam Bajpai Awasthi Mathur Kakkar Agnihotri "
     "Dixit Shukla Pandey Tripathi Mishra Dubey Chaturvedi Upadhyay Bhargava Kaul "
     "Zutshi Raina Dhar Wali Mattoo",
     "Ayaan Kriti Mihir Nandini Saurabh Tanvi Utkarsh Vani Harsh Ishita "
     "Gunjan Rachit Parul Tushar Sakshi Hemant Vidya Abhinav Yamini Chetan "
     "Bhavna Devansh Ekta Kartik Jyoti"),
]


def sample_rows() -> list[dict[str, str]]:
    rows = []
    for family, side, members in FAMILIES:
        for m in members:
            first, known_as, age, mob, tags = m.split("|")
            rows.append({
                "name": f"{first} {family}",
                "known_as": known_as,
                "family": family,
                "side": side,
                "age_group": AGE[age],
                "mobility_need": "yes" if mob == "y" else "no",
                "tags": tags,
            })
    for family, names in [("Sen", "Pia Raj"), ("Roy", "Maya Adil"), ("Shah", "Amit Rina"),
                          ("Mitra", "Ravi Asha"), ("Bose", "Indu Anuj")]:
        for name in names.split():
            rows.append(dict(name=f"{name} {family}", family=family, known_as="", side="bride",
                             age_group="adult", mobility_need="no", tags="sangeet"))
    for city, side, surnames, first in VISITORS:
        names = first.split()
        for i, family in enumerate(surnames.split()):
            for j, age in enumerate(("elder" if i % 4 == 0 else "adult", "adult", "adult",
                                     "adult", "child" if i % 3 == 0 else "adult")):
                name = names[(i * 7 + j) % len(names)]
                tags = city.lower() + (";sangeet" if j < 2 else "")
                rows.append(dict(name=f"{name} {family}", family=family, known_as="", side=side,
                                 age_group=age, mobility_need="no", tags=tags))
    return rows


def sample_csv() -> str:
    lines = [",".join(COLUMNS)]
    for r in sample_rows():
        lines.append(",".join(r[c] for c in COLUMNS))
    return "\n".join(lines) + "\n"


SAMPLE_PLAN_PATH = Path(__file__).parent / "data" / "sample_plan.json"


def sample_plan() -> dict[str, int]:
    """The frozen first plan for the sample wedding (see scripts/freeze_sample_plan.py)."""
    return json.loads(SAMPLE_PLAN_PATH.read_text())["assignment"]


def sample_profiles(guests: list[Guest]) -> None:
    """Fictional social circles for exploring the sample graph."""
    groups = {
        "Bride's family": {"Sharma", "Mehra", "Kapoor", "Agarwal", "Khanna"},
        "Groom's family": {"Verma", "Gupta", "Malhotra", "Singh", "Bansal"},
        "Family friends": {"Iyer", "Joshi", "Patel", "Tiwari"},
        "Colleagues": {"Chopra", "Saxena", "Menon", "Das"},
    }
    club_groups = {family: ["Family friends", "Friends", "Colleagues",
                            "Bride's family" if side == "bride" else "Groom's family"][i % 4]
                   for _, side, surnames, _ in VISITORS for i, family in enumerate(surnames.split())}
    for guest in guests:
        guest.group = next((group for group, families in groups.items()
                            if guest.family in families), club_groups.get(guest.family, "Friends"))
        if guest.known_as:
            guest.tags.append("vip")
        if guest.family in {"Iyer", "Mehra", "Bhatia", "Nair", "Gupta"}:
            guest.tags.append("out of town")
        if guest.family in {"Sharma", "Patel", "Verma", "Rao", "Joshi", "Das"}:
            guest.tags.append("vegetarian")
        if guest.name in {"Riya Sharma", "Riya Kapoor", "Priya Malhotra", "Kunal Mehra",
                          "Zoya Khan", "Kabir Sethi", "Arjun Menon", "Krupa Patel"}:
            guest.tags.append("wedding party")
