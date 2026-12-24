"""Exercise the keyboard-only drill path without a paid tutor request."""
import sys
from playwright.sync_api import expect, sync_playwright


def run(site):
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome")
        page = browser.new_page(viewport={"width": 1247, "height": 585})
        page.route("**/api/**", lambda route: route.fulfill(
            content_type="application/json", body="null"))
        page.goto(site.rstrip("/") + "/learn")
        drill = page.get_by_role("combobox", name="Choose a drill")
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
        for width, height in [(390, 844), (820, 1180), (1247, 585)]:
            page.set_viewport_size({"width": width, "height": height})
            expect(draft).to_have_value("I would start with the constraints.")
            expect(check).to_be_enabled()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        browser.close()


if __name__ == "__main__":
    run(sys.argv[1])
