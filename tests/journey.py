"""Run with the Pages or preview URL. Uses simulated speech and no learner records."""
import sys
from playwright.sync_api import sync_playwright
site=sys.argv[1].rstrip("/")
with sync_playwright() as pw:
    b=pw.chromium.launch(channel="chrome",args=["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"])
    p=b.new_page(viewport={"width":1280,"height":650})
    p.set_default_timeout(9000)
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
            return route.fulfill(json={"question":"Try scenario "+str(calls.count(action))})
        if action=="read":
            return route.fulfill(json={"audio":"mock"})
        route.fulfill(json=dict(score=67,lesson="Verify uniqueness",example="Count IDs",evidence=["Rank",None,"Check"]))
    p.route("**/api/studio",stub)
    p.wait_for_url(site+"/learn")
    p.evaluate("()=>{window.Audio=class {async play(){setTimeout(()=>this.onended(),100)} pause(){}}}")
    click("Start voice tutor")
    for step in range(2):
        p.get_by_text("Stop clip",exact=True).wait_for()
        p.wait_for_timeout(3200)
        assert calls.count("review")==step and "retry" not in calls
        click("Stop clip")
        p.wait_for_function("document.querySelector('textarea').value.includes('timestamp')")
        click("Reassess" if step else "Check my answer")
    p.get_by_text("67% → 67%",exact=True).first.wait_for()
    p.wait_for_timeout(400)
    assert calls==["scenario","read","review","scenario","read","read","retry","read"],calls
    p.goto(site+"/admin")
    p.get_by_text("100%",exact=True).wait_for()
    click("Unlock workspace")
    p.locator("input[type=password]").wait_for()
    assert not errors,errors
    print("Guest profile, prefill, two voice turns, pause, retry and admin gate passed")
    b.close()
