"""Verify the interview picker and workpad with fictional browser data."""
import sys
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 b=pw.chromium.launch(channel="chrome")
 p=b.new_page(viewport={"width":1247,"height":585})
 p.set_default_timeout(5000)
 profile=dict(id="test",preferences="{}")
 p.route("**/api/learner/me",lambda r:r.fulfill(json=profile))
 p.route("**/api/learner/dashboard",lambda r:r.fulfill(json=dict(profile=profile,history=[],interviews=[dict(id="abc",title="Backend Engineer",report=dict(priorities=[dict(skill="Python generators",study="Stream large files with bounded memory."),dict(skill="Retry safety",study="Prevent duplicate writes during a retry.")]))])))
 def respond(route):
    body=route.request.post_data_json
    assert body['interview']=='abc' and body['skill']=='Python generators'
    route.fulfill(json={"question":"In the interview you suggested loading an entire log file. How would you process a 12 GB file on a worker with 2 GB of memory? Explain how you’d check memory usage."} if body["action"]=="scenario" else {"lesson":"Think about when each line is read. What happens if you yield one record at a time?"})
 p.route("**/api/studio",respond)
 p.goto(sys.argv[1].rstrip('/')+'/learn',wait_until='domcontentloaded',timeout=30000)
 p.get_by_text("Python generators",exact=True).first.wait_for()
 p.evaluate("document.fonts.ready")
 assert p.locator(".startScreen").evaluate("e=>e.scrollHeight<=e.clientHeight+1")
 if "--screenshots" in sys.argv:p.screenshot(path="docs/skills.jpg")
 p.get_by_text("Python generators",exact=True).first.click()
 p.get_by_text("Get a hint").click()
 p.get_by_text("Think about when",exact=False).wait_for()
 if "--screenshots" in sys.argv:p.screenshot(path="docs/studio.jpg")
 print("Thread height",p.locator(".thread").bounding_box()["height"])
 for w,h in [(320,568),(390,844),(768,1024),(930,620),(1247,585)]:
    p.set_viewport_size(dict(width=w,height=h))
    assert p.locator(".chatPane .chatTop").evaluate("e=>e.scrollWidth<=e.clientWidth"),w
    assert p.locator(".journeySteps [aria-current]").is_visible()
    assert p.locator(".thread").bounding_box()["height"]>75
    assert p.evaluate("document.documentElement.scrollHeight<=innerHeight")
 p.get_by_role("button",name="Practice tools").click()
 p.get_by_text("Workpad",exact=True).click()
 p.get_by_label("Workpad",exact=True).fill("for line in file: yield line")
 p.get_by_text("Use as answer").click()
 assert "yield line" in p.get_by_label("Your response").input_value()
 b.close()
