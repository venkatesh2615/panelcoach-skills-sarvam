"""Run against a built preview. All tutor requests are intercepted."""
import sys
from playwright.sync_api import sync_playwright

site = sys.argv[1].rstrip("/")
with sync_playwright() as tools:
    browser = tools.chromium.launch(channel="chrome")
    page = browser.new_page()
    page.set_default_timeout(15000)
    page.route("**/api/learner/me",lambda r:r.fulfill(body="null",content_type="application/json"))
    def fixture(route):
        request = route.request.post_data_json
        if request["action"]=="scenario":
            return route.fulfill(json={"question":"How would you keep the newest row per order? Explain the decision, reasoning and verification."})
        if request["action"] == "hint":
            return route.fulfill(json={"lesson":"Explain the reason."})
        first = request["action"] == "review"
        route.fulfill(json={"score":33 if first else 100,
                            "evidence":["Rank", None, None] if first else ["Rank","latest","compare"],
                            "lesson":"Check for duplicates.", "example":"Rank by date."})
    page.route("**/api/studio", fixture)
    page.goto(site+"/learn?demo")
    page.locator(".startScreen .picker").wait_for()
    for path in ("/", "/learn"):
        page.goto(site + path)
        page.locator(".startScreen .picker" if path=="/learn" else "main").wait_for()
        for width,height in [(320,640),(390,844),(768,1024),(1280,650),(1366,768),(1440,900)]:
            page.set_viewport_size(dict(width=width,height=height))
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (path,width)
    def click(name):
        page.get_by_role("button",name=name,exact=True).click()
    click("SQL · Deduplication")
    page.locator("textarea").first.wait_for()
    for width,height in [(320,568),(390,844),(768,1024),(1247,585),(1366,768),(1440,900)]:
        page.set_viewport_size(dict(width=width,height=height))
        assert page.evaluate("document.documentElement.scrollHeight<=innerHeight && document.documentElement.scrollWidth<=innerWidth")
        assert page.locator(".thread").bounding_box()["height"]>60,(width,height)
        field=page.get_by_label("Your response")
        field.fill("A long draft with many lines.\n"*30)
        assert page.locator(".inputLine button.primary").bounding_box()["y"]<height-30
        assert page.locator(".inputLine").evaluate("e=>e.scrollWidth<=e.clientWidth")
        field.fill("")
    click("Practice tools")
    click("SQL lab")
    page.locator("td").first.wait_for(timeout=9000)
    page.get_by_label("SQL editor").fill("SELECT * FROM orders WHERE row_id IN (1,3,5)")
    click("Run query")
    page.get_by_text("All three expected",exact=False).wait_for()
    click("Close")
    page.get_by_role("checkbox").check()
    click("Get a hint")
    page.get_by_text("Explain the reason.",exact=False).wait_for()
    click("Try a sample answer")
    click("Check my answer")
    page.get_by_text("First attempt · 33%").wait_for()
    page.get_by_role("textbox",name="Your response").fill("Rank to select latest and compare.")
    click("Reassess")
    page.get_by_text("33% → 100%",exact=True).first.wait_for()
    result=page.get_by_role("region",name="Learning progress")
    assert result.get_by_text("Teach-back: evidenced").count()==3
    assert result.get_by_text("First: missing").count()==2
    assert result.get_by_text("Practise this skill again").is_visible()
    if "--screenshots" in sys.argv:
        page.screenshot(path="docs/learning-progress.jpg",full_page=True,type="jpeg",quality=82)
    page.reload()
    page.on("dialog",lambda d:d.accept())
    click("Practice history")
    click("Clear saved history")
    assert not page.evaluate('localStorage.getItem("pc.study.v1")')
    browser.close()
