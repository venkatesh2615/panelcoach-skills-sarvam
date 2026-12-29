"""Run with the Pages or preview URL. Uses simulated speech and no learner records."""
import sys
from playwright.sync_api import sync_playwright
site=sys.argv[1].rstrip("/")
with sync_playwright() as pw:
    b=pw.chromium.launch(channel="chrome",args=["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"])
    p=b.new_page(viewport={"width":1280,"height":650})
    p.set_default_timeout(15000)
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.route("**/api/learner/me",lambda r:r.fulfill(body="null",content_type="application/json"))
    p.route("**/api/panels",lambda r:r.fulfill(json=[dict(id="1",title="Engineer",panel=[],rubric=[["Design",100]])]))
    p.goto(site)
    def click(text):
        p.get_by_text(text,exact=True).first.click()
    click("Continue as guest")
    p.get_by_label("Full name").fill("Test Learner")
    p.get_by_label("Email address").fill("invalid@test")
    assert p.get_by_role("button",name="Continue",exact=True).is_disabled()
    p.get_by_label("Email address").fill("test@example.org")
    click("Continue")
    click("Start a practice interview")
    p.wait_for_function("document.querySelector('[name=email]')?.value==='test@example.org'")
    p.goto(site+"/learner")
    click("Already know your gap? Open Skill Studio")
    calls=[]
    def stub(route):
        req=route.request
        if 'multipart' in req.headers['content-type']:
            return route.fulfill(json={"transcript":"Rank by timestamp, take one row and check IDs."})
        body=req.post_data_json
        action=body['action']
        calls.append(action)
        if action=="scenario":
            return route.fulfill(json={"question":"Your Python service reads a large log file. How would you process one line at a time without loading the whole file into memory?" if calls.count(action)==1 else "How would you test memory use as the file grows?"})
        if action=="read":
            return route.fulfill(json={"audio":"mock"})
        route.fulfill(json=dict(score=67,lesson="Verify uniqueness",example="Count IDs",evidence=["Rank",None,"Check"]))
    p.route("**/api/studio",stub)
    p.wait_for_url(site+"/learn")
    p.route("**/api/studio/room", lambda r: r.fulfill(status=503, json={"error":"Tutor unavailable"}))
    click("Python")
    click("Switch to chat")
    p.get_by_label("Your response").fill("Read one line at a time and measure peak memory.")
    p.get_by_role("button",name="Live voice",exact=True).click()
    p.get_by_role("status").filter(has_text="Check microphone access").wait_for()
    click("Switch to chat")
    assert "peak memory" in p.get_by_label("Your response").input_value()
    click("Check my answer")
    p.get_by_text("First attempt · 67%").wait_for()
    p.get_by_label("Your response").fill("Stream records and compare peak memory at two file sizes.")
    click("Reassess")
    p.get_by_text("67% → 67%",exact=True).first.wait_for()
    assert calls.count("review")==1 and calls.count("retry")==1,calls
    assert not errors,errors
    print("Guest entry, validation, profile prefill, voice failure recovery and written reassessment passed")
    b.close()
