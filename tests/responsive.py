import json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

base = sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4193'
panel = [
    dict(id='p'+str(i), name=name, role=role, skills=skills, quota=5, gender=gender,
         lang='en-IN', voice=voice, years=12, level=2)
    for i, (name, role, skills, gender, voice) in enumerate([
        ('Ananya Krishnan','Staff Backend & AI Architect','System design, Python, Distributed databases','Female','simran_en_customer'),
        ('Vikram Rao','Principal Platform Engineer','Cloud architecture, Kubernetes, CI/CD','Male','dev_en_conversational'),
        ('Meera Nair','Engineering Director','Leadership, Team scale, Mentoring','Female','ishita_en_customer'),
    ])
]
report = dict(score=75, verdict='Partial interview', skills=[['System design',75],['Technical depth',None]],
              coverage=50, answered=1, quota=15, rubric=[['System design',50],['Technical depth',50]],
              counts=[1,0], anchors=['No evidence','Partial','Adequate','Strong','Excellent'],
              panel=[dict(name=panel[0]['name'],score=4,feedback='Explain the trade-off.')],
              turns=[], gaps=[], priorities=[dict(skill='Failover',why='Improve recovery.',study='Test an outage.')],
              drills=['State a decision and verify it using one relevant metric.']*7)
settings = dict(list=panel, voices={'en-IN':[item['voice'] for item in panel]}, rubric=report['rubric'], anchors=report['anchors'])
candidate = dict(title='Senior Cloud Architect',name='Guest learner',panel=panel,id='layout-test',recording=False,token='synthetic')
def stub(route):
    path=route.request.url.split('/api/')[-1]
    if path.startswith('candidate/validate/'):
        payload=candidate
    elif path.startswith('candidate/report/'):
        payload=dict(report=report,pdf=base+'/sample.pdf')
    elif path.endswith('/review'):
        payload=dict(config=candidate|dict(jd='Job requirements',resume='Synthetic learner background'),
                     report=report, pdf=base+'/sample.pdf', video=[], trace=[dict(at=0,id='test',turn=1,model='sarvam-105b',
                     stage='primary',status='ok',input=1344,output=47,cached=200,inr=.02,ms=725,rate=dict(per=1000000,input=10,cached=0.25,output=25))], events=[])
    elif path=='admin/personas':
        payload=settings
    elif path in ['panels','admin/panels','admin/learners','admin/interviews','admin/studio']:payload=[]
    elif path=='learner/me':return route.fulfill(body='{}' if '/admin/' in route.request.frame.url else 'null',content_type='application/json')
    elif path=='admin/session':payload=dict(id='test',role='owner',enabled=True)
    else: payload=dict(ok=True,recording=False)
    route.fulfill(json=payload)
def prepare(page):
    page.route('**/api/**', stub)
    page.route('**/sample.pdf', lambda route:route.fulfill(body='Preview',content_type='text/plain'))
    page.add_init_script("if(window===window.top && location.protocol.startsWith('http'))sessionStorage.admin='synthetic'")
def dimensions(page, selector):
    return page.evaluate("""selector=>{
        const element = document.querySelector(selector);
        const r = element.getBoundingClientRect();
        return [document.documentElement.scrollWidth - document.documentElement.clientWidth,
                document.documentElement.scrollHeight - document.documentElement.clientHeight,
                Math.round(r.bottom), document.documentElement.clientHeight];
    }""", selector)

routes = {
    '/learn': '.picker', '/': '.googleLogin', '/practice': '.practice',
    '/learner': '.googleLogin', '/join/layout': '.lobby-actions',
    '/interview/layout-test/complete': '.resultsFlow',
    '/admin/personas': '.cards', '/admin/interviews/new': '.builder',
    '/admin/reviews': '.reviews', '/admin/learners': '.learnerAdmin',
    '/admin/panels': '.practice', '/admin/interviews/layout-test/review': 'main',
}
with sync_playwright() as p:
    browser=p.chromium.launch(channel="chrome")
    page=browser.new_page()
    prepare(page)
    if "127.0.0.1" in base:
        page.add_init_script("if(location.pathname==='/index.html')history.replaceState(null,'',new URLSearchParams(location.search).get('route'))")
    failures=[]
    page.on('pageerror',lambda e: failures.append(str(e)))
    for path,selector in routes.items():
        page.goto(base+(("/index.html?route="+path) if "127.0.0.1" in base else path),wait_until="domcontentloaded")
        try:
            page.locator(selector).first.wait_for(timeout=4500)
        except Exception:
            failures.append((path,page.locator("body").inner_text()[:90]))
            continue
        page.evaluate('document.fonts.ready')
        results=[]
        for w,h in [(1247,585),(1280,630),(1366,600),(1024,640),(1440,810),(820,1180),(390,844),(320,568)]:
            page.set_viewport_size(dict(width=w,height=h))
            page.wait_for_timeout(65)
            dx,dy,_,_=dimensions(page,selector)
            results.append(dy)
            if dx>1 or (w>=1024 and path in ['/learn','/','/practice','/learner','/join/layout'] and dy>1):
                failures.append((path,w,h,dx,dy))
        print(path,results,flush=True)
    browser.close()
    assert not failures,failures
