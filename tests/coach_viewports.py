"""Review a local PanelCoach build with the synthetic review session. No model calls by default."""
import json
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

SIZES = [(1366,620),(1280,620),(1280,720),(1440,820),(1512,880),(1728,1000),
         (768,1024),(1024,768),(390,844),(320,568),(1366,600),(1536,864),
         (1152,552),(1228,600),(1366,640),(1280,600),(1440,640),(1536,738),(1024,600)]
BASE = "http://127.0.0.1:5277"
OUTPUT = Path(".local/phase")
SHOTS = OUTPUT / "screens"
SHOTS.mkdir(parents=True, exist_ok=True)


def setup(page, session):
    page.set_default_timeout(15500)
    page.add_init_script("""sessionStorage.setItem(%s,%s);
      if(location.search==='?guest')sessionStorage.setItem('pc.guest',JSON.stringify({name:'Kavitha'}));
      if(location.search==='?lesson')sessionStorage.setItem('pc.lesson', JSON.stringify({
      owner:"owner-1",skill:"Threat modeling", interview:%s,day:-1,goal:"State a rollback threshold"}))
    """ % tuple(json.dumps(session[k]) for k in ("id","token","id")))
    page.on("dialog", lambda d:d.dismiss())


def viewports(page, name, locked, ask, failures):
    entry = name in ("home", "guest-form")
    sizes = SIZES
    setup_action = {
        "practice": ".practice form .full", "selected": ".practice form .full",
        "document": ".sourceDropZone label.button", "video": ".sourceFormBlock .primary",
        "lobby": ".lobby-actions .full",
    }.get(name)
    for w,h in sizes:
        page.set_viewport_size({"width":w,"height":h})
        page.wait_for_timeout(55)
        page.evaluate("document.fonts.ready")
        metrics = page.evaluate("""() => {
          const doc=document.documentElement;
          const visible = s=>[...document.querySelectorAll(s)].find(el=>el.offsetWidth);
          const box = s=>visible(s)?.getBoundingClientRect();
          const composer = box('.composer');
          const main = box('.startMainBtn,.coachCard,.sourceTabs button');
          return {dx:doc.scrollWidth-innerWidth,dy:doc.scrollHeight-innerHeight,
            composer:composer && Math.ceil(composer.bottom-innerHeight),
            actionTop:main && Math.round(main.top)};
        }""")
        if metrics['dx']>0 or ((locked or (entry and w>=1024)) and metrics['dy']>0) or (metrics.get('composer') or 0)>1 or (metrics.get('actionTop') or 0)>=h:
            failures.append((name,w,h,metrics))
        if setup_action and w >= 1024:
            rect = page.locator(setup_action).first.bounding_box()
            if (metrics["dy"] > 0 or not rect or rect["y"] < 0 or rect["x"] < 0
                    or rect["y"] + rect["height"] > h or rect["x"] + rect["width"] > w):
                failures.append((name,w,h,"setup overflow",metrics,rect))
        if entry:
            issue = page.evaluate("""() => {
              const button = document.querySelector('.entry > .pcAskLaunch');
              if (!button || document.querySelector('header .pcAskLaunch')) return 'wrong launcher';
              const r=button.getBoundingClientRect();
              if (r.width!==r.height || innerWidth-r.right>30 || innerHeight-r.bottom>30 ||
                  !button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
                return 'launcher placement';
              const actions=document.querySelectorAll('.startMainBtn,.entryCard button,.introActions a,.entryCard input');
              for (const el of actions) {
                const a=el.getBoundingClientRect();
                if (a.left<0 || a.right>innerWidth+1 || (innerWidth>=1024 && a.bottom>innerHeight+1))
                  return 'action outside viewport';
                if (r.left<a.right && r.top<a.bottom && r.bottom>a.top && r.right>a.left)
                  return 'launcher overlaps '+el.tagName;
              }
            }""")
            if issue: failures.append((name,w,h,issue))
        if (w,h) in ((1366,620),(390,844)):
            page.screenshot(path=SHOTS/f"{name}-{w}.png",animations="disabled")
        if ask:
            page.locator(".pcAskLaunch:visible").first.click()
            pane=page.locator(".pcAsk:visible").first
            pane.wait_for()
            page.wait_for_timeout(80)
            overflow=pane.evaluate("""a=>{
                const r=a.getBoundingClientRect(),t=a.querySelector('textarea')?.getBoundingClientRect();
                return [a.scrollWidth-a.clientWidth,a.scrollHeight-a.clientHeight,
                  r.right-innerWidth,r.bottom-innerHeight,-r.left,-r.top,t?t.bottom-innerHeight:999,
                  document.documentElement.scrollWidth-innerWidth];
            }""")
            if max(overflow)>1:
                failures.append((name,w,h,'Ask',overflow))
            if (w,h) in ((1366,620),(390,844)) and name in ("learner","audit","practice"):
                page.screenshot(path=SHOTS/f"{name}-ask-{w}.png",animations="disabled")
            pane.locator('[aria-label="Close"]').click()
            page.wait_for_timeout(30)
    print(name,len(sizes),"viewports",len(failures),"failures so far",flush=True)


def launch(pw):
    path=Path(os.environ.get('LOCALAPPDATA',''))/'ms-playwright/chromium-1248/chrome-win64/chrome.exe'
    return pw.chromium.launch(executable_path=str(path) if path.is_file() else None)


def main():
    session=json.loads((OUTPUT/"session.json").read_text())
    routes=dict(home="/",learner="/learner",guest="/learner?guest",practice="/practice",
        document="/docs/new",video="/video/new",tour="/tour",studio="/learn",
        lobby="/join/"+session["invite"],report="/interview/"+session["id"]+"/complete",
        invite="/admin/interviews/new",panels="/admin/panels",personas="/admin/personas",
        audit="/admin/reviews",review="/admin/interviews/"+session["id"]+"/review",cohort="/admin/learners")
    errors=[]
    with sync_playwright() as pw:
        b=launch(pw)
        page=b.new_page(color_scheme=os.getenv("PC_THEME","dark"))
        page.set_content('<main style="padding:60px;font:22px/1.5 Arial"><h1>Database failover</h1><p>Measure replication lag before promotion. Fence the former primary to prevent two active database writers. Verify only one node can commit after failover.</p></main>')
        page.pdf(path=OUTPUT/"synthetic.pdf")
        setup(page,session)
        page.on('pageerror',lambda e:errors.append(str(e)[:150]))
        for name,path in routes.items():
            if len(sys.argv)>1 and name not in sys.argv[1:]:
                continue
            try:
                page.set_viewport_size({"width":1366,"height":620})
                page.set_extra_http_headers({"X-Guest-Test":"1"} if name in ("home","guest") else {})
                page.goto(BASE+path,wait_until="domcontentloaded",timeout=45000)
                page.locator(".picker" if name=="studio" else ".pcAskLaunch:visible").first.wait_for()
                page.wait_for_timeout(320)
                if name in ("learner","practice","document","video","audit","guest"):
                    page.emulate_media(color_scheme="light")
                    page.wait_for_timeout(200)
                    page.screenshot(path=SHOTS/f"{name}-light.png",animations="disabled")
                    page.emulate_media(color_scheme="dark")
                viewports(page,name,path.startswith("/admin/") or name=="studio",name!="studio",errors)
                if name=="practice":
                    page.locator('select[name="role"]').select_option(index=1)
                    page.locator(".role-preview article").first.wait_for()
                    viewports(page,"selected",False,False,errors)
                if name=="home":
                    page.set_viewport_size({"width":1366,"height":620})
                    switch=page.get_by_role("switch",name="Dark mode")
                    previous=page.locator("html").get_attribute("data-theme")
                    switch.click()
                    page.wait_for_function("t=>document.documentElement.dataset.theme!==t",arg=previous)
                    page.locator(".guestBtn").click()
                    page.locator("form.entryCard").wait_for()
                    viewports(page,"guest-form",False,True,errors)
                    switch.press("Home")
            except Exception as exc:
                errors.append((name,str(exc)[:160]))
                page.screenshot(path=SHOTS/f"{name}-error.png")
        b.close()
    print(json.dumps(errors))
    if errors: raise SystemExit(1)


if __name__=="__main__":
    main()
