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

    page.goto(url)
    stats = page.locator(".stats")
    expect(stats).to_contain_text("140 guests")
    page.evaluate("document.fonts.ready")
    camera_check(page, ".graph canvas")
    button("Reset view").click()
    button("Zoom in").click()
    expect(page.locator(".percent")).to_have_text("120%")
    button("2D").click()
    button("3D").click()
    page.get_by_role("button", name="Bride's family").click()
    button("Guest list").click()
    expect(page.locator("tbody tr")).to_have_count(36)
    button("Seating map").click()
    button("3D").click()
    expect(page.locator(".hall-table")).to_have_count(15)
    camera_check(page, ".model canvas")
    button("Reset view").click()
    page.locator(".hall-table").first.press("Enter")
    expect(page.locator(".table-details")).to_contain_text("Table 1")
    button("Close").click()
    button("Graph view").click()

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
    expect(stats).to_contain_text("140 guests")

    button("Import guests").click()
    file = page.locator("#guest-file")

    def upload(content):
        file.set_input_files({"name": "guests.csv", "mimeType": "text/csv", "buffer": content.encode()})

    upload("name,family\n,Sharma\n")
    expect(page.get_by_role("dialog")).to_contain_text("Name is missing")
    upload("name,family\n" + "".join(f"Guest {i},Family {i}\n" for i in range(150)))
    expect(stats).to_contain_text("150 guests", timeout=15000)
    expect(page.locator(".avatar.photo")).to_have_count(0)
    camera_check(page, ".graph canvas")
    button("Add guest").click()
    page.get_by_label("Full name").fill("Overflow")
    page.get_by_label("Family", exact=True).fill("Extra")
    page.get_by_role("dialog").get_by_role("button", name="Add guest").click()
    expect(page.get_by_role("alert")).to_contain_text("1 seat short")
    button("Cancel").click()
    page.go_back()
    expect(stats).to_contain_text("140 guests")
    page.go_forward()
    expect(stats).to_contain_text("150 guests")
    page.set_viewport_size({"width": 360, "height": 800})
    button("Seating map").click()
    expect(page.locator("svg.hall-map")).to_have_attribute("viewBox", "0 0 520 900")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://localhost:5173/")
    args = parser.parse_args()
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        page.set_default_timeout(10000)
        errors = []
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        check(page, args.url)
        assert not errors, errors
        browser.close()
        print("Workspace checks passed")
