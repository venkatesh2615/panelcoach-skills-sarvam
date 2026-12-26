"""Exercise the deployed UI with isolated synthetic learner responses."""
from playwright.sync_api import sync_playwright
import sys
site=sys.argv[1].rstrip('/')
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome')
    page=b.new_page()
    page.set_default_timeout(12000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.goto(site+'/learner')
    page.get_by_text("Continue with Google").wait_for()
    page.locator(".googleLogin img").wait_for()
    page.locator(".googleLogin img").evaluate("img=>img.decode()")
    page.screenshot(path="docs/login.jpg")
    page.get_by_text('Continue with Google').click()
    page.wait_for_url("https://accounts.google.com/**")
    assert 'error' not in page.url.split('?')[0]
    print("Google account selection reached")
    profile=dict(id='demo',email='learner@example.org',name='Priya Mehta',preferences='{}')
    history=[dict(date='2026-12-25T10:00:00Z',id=str(i),skill=skill,scores=scores,lesson='Explain how to verify your decision.',next='Example',day=-1,links=[]) for i,(skill,scores) in enumerate([('System design',[33]),('SQL · Deduplication',[33,100]),('Communication',[67,100])])]
    data=dict(profile=profile,history=history,interviews=[dict(id='demo',title='Data Analyst',scheduled=1798189200000,demo=True,report=dict(score=75,priorities=[],drills=[]))])
    page.route('**/api/learner/me',lambda r:r.fulfill(json=profile))
    page.route('**/api/learner/dashboard',lambda r:r.fulfill(json=data))
    page.goto(site+'/learner')
    page.get_by_text('Welcome, Priya').wait_for()
    for w,h in [(320,640),(390,844),(768,1024),(1280,650),(1366,768),(1440,900)]:
        page.set_viewport_size(dict(width=w,height=h))
        for name in ['Skills','Interviews','Resources','Settings','Overview']:
            page.get_by_role('button',name=name,exact=True).click()
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth"),(w,name)
    page.screenshot(path="docs/learner.jpg",full_page=True)
    page.get_by_text("Resume reassessment").click()
    page.get_by_text("First attempt · 33%",exact=True).wait_for()
    page.get_by_role("textbox",name="Your response").fill("I would explain the trade-off and verify the result with a test.")
    page.get_by_role("button",name="Reassess",exact=True).wait_for()
    assert not errors,errors
    print("Dashboard tabs, fit and resume passed")
    b.close()
