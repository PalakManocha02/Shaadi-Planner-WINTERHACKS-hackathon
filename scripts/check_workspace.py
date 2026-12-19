"""Run against a local dev server with Playwright and Chrome. Uses invented guests."""

import argparse
from playwright.sync_api import expect, sync_playwright


def camera_check(page, selector):
    """Exercise a real drag, report rAF timing and check for unwanted idle paints."""
    canvas = page.locator(selector)
    box = canvas.bounding_box()
    x, y = box["x"] + 30, box["y"] + 100
    page.mouse.move(x, y)
    page.mouse.down()
    result = canvas.evaluate("""async (el, [x, y]) => {
        const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
        const context = el.getContext('2d')
        const clear = context.clearRect.bind(context)
        let draws = 0
        context.clearRect = (...args) => { draws++; clear(...args) }
        const times = []
        let prev = await frame()
        for (let i = 0; i < 125; i++) {
            el.dispatchEvent(new PointerEvent('pointermove', {
                pointerId: 1, pointerType: 'mouse', clientX: x + i * 3,
                clientY: y + Math.sin(i / 20) * 12, buttons: 1, bubbles: true,
            }))
            const now = await frame()
            if (i >= 5) times.push(now - prev)
            prev = now
        }
        await frame()
        const moving = draws
        await new Promise(resolve => setTimeout(resolve, 1000))
        delete context.clearRect
        return {moving, idle: draws - moving, p95ms: times.sort((a,b) => a-b)[113],
            fps: Math.round(1000 * times.length / times.reduce((a, b) => a + b))}
    }""", [x, y])
    page.mouse.up()
    assert result["moving"] > 60 and result["idle"] == 0, result
    print(selector, result)


def check(page, url):
    def button(name):
        return page.get_by_role("button", name=name, exact=True)

    page.emulate_media(color_scheme="light")
    page.goto(url)
    stats = page.locator(".stats")
    expect(stats).to_contain_text("400 guests")
    expect(page.locator(".board-heading h1")).to_have_text("Seating plan")
    expect(page.locator(".event")).to_contain_text("Aanya & Vihaan")
    expect(page.locator(".event img")).to_be_visible()
    expect(page.locator("html")).to_have_attribute("data-theme", "light")
    expect(page.locator(".sidebar nav button")).to_have_count(5)
    expect(page.locator("header .filter")).to_have_count(2)
    button("Dark").click()
    page.reload()
    expect(button("Dark")).to_have_attribute("aria-pressed", "true")
    expect(page.locator("html")).to_have_attribute("data-theme", "dark")
    button("Light").click()
    expect(page.locator("html")).to_have_attribute("data-theme", "light")
    button("Tags").click()
    page.locator(".filters").get_by_role("button", name="Sangeet").click()
    expect(page.locator(".active-filter")).to_contain_text("Sangeet")
    page.locator(".active-filter").click()
    expect(page.locator(".board .occupied")).to_have_count(400)
    expect(page.locator(".board .hall-table")).to_have_count(40)
    assert not page.locator("canvas").count()
    page.evaluate("document.fonts.ready")
    for width, height in [(1280, 720), (1024, 768), (1440, 900)]:
        page.set_viewport_size({"width": width, "height": height})
        assert page.locator(".guest-list").evaluate("el => el.scrollHeight <= el.clientHeight + 1")
        assert page.locator(".seating").evaluate("el => el.scrollWidth <= el.clientWidth")
    button("Collapse sidebar").click()
    button("Open sidebar").click()
    page.keyboard.press("Control+k")
    page.keyboard.type("Table 40")
    page.keyboard.press("Enter")
    expect(page.locator(".inspector-controls")).to_contain_text("Table 40")
    page.locator('[data-table="40"]').press("ArrowLeft")
    page.keyboard.press("Enter")
    expect(page.locator(".inspector-controls")).to_contain_text("Table 39")
    page.get_by_label("Seat colors").select_option("age")
    expect(page.locator(".board-legend")).to_contain_text("Infant")
    page.locator('[data-table="1"]').click()
    button("Swap Kamla Sharma").click()
    page.locator('[data-table="2"]').click()
    page.locator(".swap:not(:disabled)").first.click()
    expect(page.get_by_role("alert")).to_contain_text("step-free")
    button("Cancel swap").click()
    button("Swap Nikhil Malhotra").click()
    page.locator('[data-table="1"]').click()
    button("Swap Riya Sharma").click()
    expect(page.get_by_role("dialog")).to_contain_text("Table 2")
    button("Confirm swap").click()
    expect(page.locator(".table-details")).to_contain_text("Nikhil Malhotra")
    page.reload()
    button("Undo swap").click()
    page.locator('[data-table="1"]').click()
    expect(page.locator(".table-details")).to_contain_text("Riya Sharma")
    button("Guest graph").click()
    page.wait_for_selector(".graph canvas")
    page.evaluate("document.fonts.ready")
    camera_check(page, ".graph canvas")
    button("Reset view").click()
    button("Zoom in").click()
    expect(page.locator(".percent")).to_have_text("120%")
    button("2D").click()
    button("3D").click()
    button("Guest groups").click()
    page.locator(".filters").get_by_role("button", name="Bride's family").click()
    button("Guest list").click()
    expect(page.locator("tbody tr")).to_have_count(66)
    button("Seating plan").click()
    button("3D").click()
    expect(page.locator(".hall-table")).to_have_count(40)
    camera_check(page, ".model canvas")
    button("Reset view").click()
    page.locator(".hall-table").first.press("Enter")
    expect(page.locator(".table-details")).to_contain_text("Table 1")
    button("Close table details").click()
    button("Guest graph").click()

    page.keyboard.press("Control+k")
    page.keyboard.type("Nani")
    page.locator(".match").first.click()
    drawer = page.locator(".drawer")
    expect(drawer).to_contain_text("Kamla Sharma")
    expect(drawer).to_contain_text("Step-free")
    button("Edit guest").click()
    page.get_by_label("Linked guests").fill("Zoya Khan")
    page.locator(".link-results button").first.click()
    page.get_by_label("Notes").fill("Meet at the door")
    button("Save changes").click()
    expect(drawer).to_contain_text("Meet at the door")
    drawer.locator(".person").first.click()
    expect(drawer.locator(".identity")).to_contain_text("Zoya Khan")
    expect(drawer.locator(".connections").first).to_contain_text("Kamla Sharma")
    button("Close").click()
    page.reload()
    expect(stats).to_contain_text("400 guests")

    button("Import guests").click()
    file = page.locator("#guest-file")

    def upload(content):
        file.set_input_files({"name": "guests.csv", "mimeType": "text/csv", "buffer": content.encode()})

    upload("name,family\n,Sharma\n")
    expect(page.get_by_role("dialog")).to_contain_text("Name is missing")
    upload("name,family\n" + "".join(f"Guest {i},Family {i}\n" for i in range(401)))
    expect(page.get_by_role("dialog")).to_contain_text("limit is 400")
    upload("name,family\n" + "".join(f"Guest {i},Family {i}\n" for i in range(400)))
    expect(page.get_by_role("dialog")).to_have_count(0, timeout=15000)
    expect(page.locator(".event")).to_contain_text("My wedding")
    expect(page.locator(".event img")).to_have_count(0)
    expect(stats).to_contain_text("400 guests")
    button("Guest graph").click()
    page.wait_for_selector(".graph canvas")
    expect(page.locator(".avatar.photo")).to_have_count(0)
    camera_check(page, ".graph canvas")
    button("Add guest").click()
    page.get_by_label("Full name").fill("Overflow")
    page.get_by_label("Family", exact=True).fill("Extra")
    page.get_by_role("dialog").get_by_role("button", name="Add guest").click()
    expect(page.get_by_role("alert")).to_contain_text("1 seat short")
    button("Cancel").click()
    page.go_back()
    expect(page.locator(".guest-list")).to_contain_text("Kamla Sharma")
    page.go_forward()
    expect(page.locator(".guest-list")).to_contain_text("Guest 0")
    page.set_viewport_size({"width": 360, "height": 800})
    button("Open menu").click()
    button("Dark").click()
    button("Guest list").click()
    expect(page.locator(".list-view")).to_be_visible()
    button("Open menu").click()
    page.set_viewport_size({"width": 1024, "height": 768})
    expect(button("Add guest")).to_be_enabled()
    page.set_viewport_size({"width": 360, "height": 800})
    button("Open menu").click()
    button("Seating plan").click()
    expect(page.locator(".board .hall-table")).to_have_count(40)
    page.locator('[data-table="40"]').click()
    expect(page.locator(".inspector-controls")).to_contain_text("Table 40")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://localhost:5173/")
    args = parser.parse_args()
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        page.set_default_timeout(18000)
        errors = []
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        check(page, args.url)
        assert not errors, errors
        browser.close()
        print("Workspace checks passed")
