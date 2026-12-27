"""Capture expanded deployed language selectors for visual verification."""
import sys
from playwright.sync_api import sync_playwright

def verify_labels(select, expected):
    options = select.locator("option").evaluate_all("els => els.map(e => [e.value, e.textContent.trim()])")
    assert len(dict(options)) == len(options) == expected
    for code, label in options:
        if code == "en-IN":
            assert label == "English"
        else:
            assert "(" in label and label.endswith(")") and not label.isascii(), (code, label)
    select.select_option("ta-IN")
    assert select.input_value() == "ta-IN" and "தமிழ்" in select.locator("option:checked").inner_text()


site = sys.argv[1].rstrip("/")
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel="chrome")
    page = browser.new_page(viewport={"width": 1280, "height": 900}, device_scale_factor=1)
    page.goto(site + "/practice")
    study = page.get_by_label("Study notes")
    study.wait_for()
    verify_labels(study, 23)
    study.evaluate("el => { el.size = 23; el.style.width = '100%'; el.style.height = 'auto'; }")
    study.scroll_into_view_if_needed()
    page.screenshot(path="docs/study-languages.jpg", type="jpeg", quality=85)

    page.goto(site + "/learn")
    page.get_by_role("button", name="Deduplication").click()
    page.get_by_text("Tutor settings").click()
    voice = page.get_by_label("Tutor language")
    voice.wait_for()
    verify_labels(voice, 11)
    voice.evaluate("el => { el.size = 11; el.style.width = '100%'; el.style.height = 'auto'; el.style.color = '#ffffff'; el.style.background = '#20333f'; for (const option of el.options) { option.style.color = '#ffffff'; option.style.background = '#20333f'; } }")
    voice.scroll_into_view_if_needed()
    page.screenshot(path="docs/voice-languages.jpg", type="jpeg", quality=85)
    browser.close()
