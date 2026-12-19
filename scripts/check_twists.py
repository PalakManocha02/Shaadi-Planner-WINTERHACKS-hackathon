"""Run the rehearsal, connection, seat pass and photo relay flows in Chrome."""
import argparse
import re
import struct
from tempfile import TemporaryDirectory
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


def check(page, url, api=None):
    api = (api or url.rstrip("/") + "/api").rstrip("/")

    def button(name):
        return page.get_by_role("button", name=name, exact=True)

    def click(name):
        button(name).click()

    def live():
        return page.request.get(api + "/weddings/" + page.url.split("/")[-1]).json()

    def preview():
        with page.expect_response("**/previews") as response:
            click("Preview changes")
        assert response.value.ok, response.value.json()
        return response.value.json()["wedding"]

    page.goto(url)
    expect(page.locator(".stats")).to_contain_text("400 guests")
    initial = live()
    click("Guest graph")
    click("Small world")
    chain = page.locator(".chain")
    expect(chain).to_contain_text("Sharma family")
    expect(chain).to_contain_text("Shared tag")
    page.get_by_label("To", exact=True).select_option("g6")
    expect(chain).to_contain_text("No path found")
    page.get_by_label("Include tablemates").check()
    expect(chain).to_contain_text("Table 1 together")
    click("Keep apart")
    expect(page.get_by_label("First target 1")).to_have_value("g1")
    expect(page.get_by_label("Second target 1")).to_have_value("g6")
    page.get_by_label("Protect a guest or table").select_option("table-1")
    click("Preview changes")
    expect(page.get_by_role("alert")).to_contain_text("selected seats held", timeout=15000)
    click("All plot twists")

    # Resolve duplicate names: the reader asks instead of guessing, and lists
    # requests that aren't seating changes as not handled.
    message = page.get_by_label("Family message")
    message.fill("Riya and Nani together. Make it snow.")
    click("Review requests")
    expect(page.locator(".not-handled")).to_contain_text("Make it snow")
    expect(page.locator(".question")).to_contain_text("Which Riya")
    expect(button("Preview changes")).to_be_disabled()
    page.get_by_label("First target 1").select_option("g25")
    expect(page.locator(".question")).to_have_count(0)
    expect(button("Preview changes")).to_be_enabled()
    click("All plot twists")

    # A message with no seating change says so and offers examples to try.
    message.fill("Hello! Please book a cab for Dadi.")
    click("Review requests")
    expect(page.locator(".no-change")).to_contain_text("I didn't find a seating change here")
    expect(page.locator(".no-change")).to_contain_text("book a cab")
    page.locator(".no-change .examples button").first.click()
    expect(message).not_to_have_value("Hello! Please book a cab for Dadi.")

    click("Try an example")
    click("Review requests")
    expect(page.locator(".draft-row")).to_have_count(3)
    choice = preview()
    assert len(choice["plan"]["assignment"]) == 399
    assert live()["plan"] == initial["plan"]
    click("Before")
    click("After")
    click("Replay moves")
    page.locator(".route-row .person").first.click()
    with page.expect_response("**/previews") as candidate:
        page.locator(".route-row .icon").first.click()
    second = candidate.value.json()["wedding"]
    protected = choice["plan"]["moves"][0]["guest_id"]
    assert second["plan"]["assignment"][protected] == initial["plan"]["assignment"][protected]
    page.get_by_role("button", name=re.compile("^Take A")).click()
    click("Guest list")
    click("Plot twists")
    click("Apply this plan")
    expect(button("Undo change")).to_be_visible()
    assert live() == choice
    page.locator(".route-row .icon").first.click()
    click("Mint")
    expect(page.locator(".seat-pass canvas")).to_have_attribute(
        "aria-label", re.compile("Fictional wedding.*Aanya & Vihaan"))
    with page.expect_download() as download:
        click("Save PNG")
    with TemporaryDirectory() as directory:
        path = Path(directory) / "pass.png"
        download.value.save_as(path)
        data = path.read_bytes()
        assert data[:8] == b"\x89PNG\r\n\x1a\n" and struct.unpack(">II", data[16:24]) == (1080, 1400)
    click("Close")
    page.reload()
    click("Plot twists")
    click("Last change")
    click("Undo change")
    click("Restore plan")
    expect(page.locator(".restored")).to_be_visible()
    restored = live()
    assert restored["guests"] == initial["guests"] and restored["rules"] == []
    assert restored["plan"]["assignment"] == initial["plan"]["assignment"]

    page.set_viewport_size({"width": 360, "height": 800})
    page.locator(".ticket").nth(1).click()
    click("Preview changes")
    expect(page.get_by_role("alert")).to_contain_text("1 seat short")
    click("All plot twists")
    page.locator(".ticket").first.click()
    click("Preview changes")
    expect(button("Apply this plan")).to_be_visible(timeout=16000)
    assert live()["plan"]["version"] == restored["plan"]["version"]
    for selector in [".twists", ".projection", ".review-panel"]:
        assert page.locator(selector).evaluate("e => e.scrollWidth <= e.clientWidth + 1"), selector

    # A second tab changes the wedding while we are still reviewing.
    guest = {**restored["guests"][0], "notes": "Seat pass collected"}
    updated = page.request.post(api + "/weddings/" + restored["id"] + "/guests",
                                data={"guest": guest, "base_version": restored["plan"]["version"]})
    assert updated.ok
    click("Apply this plan")
    expect(button("Reload wedding")).to_be_visible()
    click("Reload wedding")
    click("Open menu")
    click("Photo relay")
    pair = page.locator(".relay-pair span")
    expect(pair).to_have_count(2)
    first_pair = pair.all_text_contents()
    page.reload()
    click("Open menu")
    click("Photo relay")
    expect(pair).to_have_text(first_pair)
    click("Skip for now")
    click("Got the shot")
    page.reload()
    click("Open menu")
    click("Photo relay")
    expect(page.locator(".relay-score")).to_have_text("1 of 40 photos")
    click("Undo")
    for _ in range(40):
        click("Got the shot")
    click("New round")
    expect(page.locator(".relay-score")).to_have_text("0 of 40 photos")
    click("Close relay")
    expect(page.locator(".board .hall-table")).to_have_count(40)

    click("Open menu")
    click("Import guests")
    csv = b"name,family,known_as\nJon Bell,Bell,JB\nSara Bell,Bell,\nZahra Sen,Sen,\n"
    page.locator("#guest-file").set_input_files({"name": "tiny.csv", "mimeType": "text/csv", "buffer": csv})
    expect(page.locator(".stats")).to_contain_text("3 guests")
    click("Open menu")
    click("Plot twists")
    expect(page.locator(".tickets")).to_contain_text("Bell")
    message.fill("JB near food. Add 1 to Sen.")
    click("Review requests")
    small = preview()
    assert len(small["plan"]["assignment"]) == 4 and small["plan"]["assignment"]["g1"] in (8, 16, 24, 32, 40)
    assert len(live()["guests"]) == 3


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://localhost:5173/")
    parser.add_argument("--api", help="API base when it is not <url>/api, e.g. the deployed API Gateway URL + /api")
    args = parser.parse_args()
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        page.set_default_timeout(18000)
        errors = []
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        check(page, args.url, args.api)
        assert not errors, errors
        browser.close()
        print("Plot twists, Small world, seat passes and photo relay passed")
