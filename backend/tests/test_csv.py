"""F1 Guest list upload."""
from shaadi.guests_csv import TEMPLATE, parse_guest_csv
from shaadi.sample import sample_csv


def test_sample_wedding_has_400_guests():
    r = parse_guest_csv(sample_csv())
    assert r.ok and len(r.guests) == 400
    assert not r.duplicates


def test_template_parses():
    r = parse_guest_csv(TEMPLATE)
    assert r.ok
    nani = r.guests[0]
    assert nani.known_as == "Nani" and nani.age_group == "elder" and nani.mobility_need


def test_only_name_and_family_required_and_blanks_default():
    r = parse_guest_csv("family,name\nSharma,Riya Sharma\n")
    assert r.ok
    g = r.guests[0]
    assert g.age_group == "adult" and g.mobility_need is False and g.tags == []


def test_blank_age_and_mobility_cells_default():
    r = parse_guest_csv("name,family,age_group,mobility_need\nRiya,Sharma,,\n")
    assert r.ok and r.guests[0].age_group == "adult" and not r.guests[0].mobility_need


def test_missing_required_column():
    r = parse_guest_csv("name,side\nRiya,bride\n")
    assert not r.ok and r.errors[0].line == 1 and "family" in r.errors[0].reason


def test_bad_rows_listed_by_line_and_nothing_loads():
    text = (
        "name,family,age_group,mobility_need\n"
        "Riya Sharma,Sharma,adult,no\n"
        ",Sharma,adult,no\n"           # line 3: no name
        "Aarav Sharma,Sharma,kid,no\n"  # line 4: bad age group
        "Kamla Sharma,Sharma,elder,maybe\n"  # line 5: bad mobility
    )
    r = parse_guest_csv(text)
    assert not r.ok
    assert [e.line for e in r.errors] == [3, 4, 5]
    assert "name is missing" in r.errors[0].reason.lower()
    assert "kid" in r.errors[1].reason
    assert "maybe" in r.errors[2].reason
    assert r.guests == []


def test_more_than_400_refused_with_limit_shown():
    rows = "".join(f"Guest {i},Fam{i % 20}\n" for i in range(401))
    r = parse_guest_csv("name,family\n" + rows)
    assert not r.ok and "401" in r.too_many and "400" in r.too_many


def test_400_allowed():
    rows = "".join(f"Guest {i},Fam{i % 20}\n" for i in range(400))
    assert parse_guest_csv("name,family\n" + rows).ok


def test_same_name_same_family_flagged_as_possible_duplicate():
    r = parse_guest_csv("name,family\nRiya Sharma,Sharma\nRiya Sharma,sharma\nRiya Sharma,Kapoor\n")
    assert r.ok and len(r.guests) == 3
    assert len(r.duplicates) == 1 and "Line 3" in r.duplicates[0]


def test_tags_split_on_semicolons():
    r = parse_guest_csv('name,family,tags\nRiya,Sharma,"college; school"\n')
    assert r.guests[0].tags == ["college", "school"]
