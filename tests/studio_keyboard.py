"""Exercise the keyboard-only drill path without a paid tutor request."""
import sys
from playwright.sync_api import expect, sync_playwright


def run(site):
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome")
        page = browser.new_page(viewport={"width": 1247, "height": 585})
        page.route("**/api/**", lambda route: route.fulfill(
            content_type="application/json", body="null"))
        page.route("**/api/studio", lambda route: route.fulfill(
            json={"score": 33, "evidence": ["I would start with the constraints.", None, None],
                  "lesson": "State the cause and a measurable check.",
                  "example": "Compare two options and verify the result."}))
        page.goto(site.rstrip("/") + "/learn")
        drill = page.get_by_role("combobox", name="Choose a drill")
        expect(page.get_by_role("group", name="Practice progress")).to_be_visible()
        expect(page.get_by_role("heading", name="Orders arrive twice. How would you keep the newest row for each order ID?")).to_have_attribute("aria-live", "polite")
        drill.focus()
        drill.press("ArrowDown")
        expect(drill).to_have_value("System design")
        custom = page.get_by_role("textbox", name="Custom skill")
        custom.focus()
        page.keyboard.type("Explaining a trade-off")
        custom.press("Enter")
        expect(page.get_by_role("heading", level=1)).to_have_text("Explaining a trade-off")
        draft = page.get_by_role("textbox", name="Your response")
        draft.focus()
        page.keyboard.type("I would start with the constraints.")
        page.keyboard.press("Tab")
        check = page.get_by_role("button", name="Check my answer")
        expect(check).to_be_focused()
        draft.press("Control+Enter")
        expect(page.get_by_text("First attempt · 33%", exact=True)).to_be_visible()
        expect(draft).to_have_value("")
        for width, height in [(390, 844), (820, 1180), (1247, 585)]:
            page.set_viewport_size({"width": width, "height": height})
            expect(draft).to_have_value("")
            expect(page.get_by_role("button", name="Reassess")).to_be_disabled()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        browser.close()


if __name__ == "__main__":
    run(sys.argv[1])
