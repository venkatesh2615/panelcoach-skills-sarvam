"""Run against a built preview. All tutor requests are intercepted."""
import sys
from playwright.sync_api import sync_playwright

site = sys.argv[1].rstrip("/")
with sync_playwright() as tools:
    browser = tools.chromium.launch(channel="chrome")
    page = browser.new_page()
    def fixture(route):
        request = route.request.post_data_json
        if request["action"] == "hint":
            return route.fulfill(json={"lesson":"Explain the reason."})
        first = request["action"] == "review"
        route.fulfill(json={"score":33 if first else 100,
                            "evidence":["Rank", None, None] if first else ["Rank","latest","compare"],
                            "lesson":"Check for duplicates.", "example":"Rank by date."})
    page.route("**/api/studio", fixture)
    for path in ("/", "/learn"):
        page.goto(site + path)
        page.locator("main").wait_for()
        for width,height in [(320,640),(390,844),(768,1024),(1280,650),(1366,768),(1440,900)]:
            page.set_viewport_size(dict(width=width,height=height))
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (path,width)
    def click(name):
        page.get_by_role("button",name=name,exact=True).click()
    page.get_by_role("checkbox").check()
    click("Get a hint")
    page.get_by_text("Explain the reason.",exact=False).wait_for()
    click("Try a sample answer")
    click("Check my answer")
    page.get_by_text("First attempt · 33%").wait_for()
    page.get_by_role("textbox",name="Your response").fill("Rank to select latest and compare.")
    click("Reassess")
    page.get_by_text("33% → 100%",exact=True).first.wait_for()
    page.reload()
    page.on("dialog",lambda d:d.accept())
    click("Clear saved history")
    assert not page.evaluate('localStorage.getItem("pc.study.v1")')
    browser.close()
