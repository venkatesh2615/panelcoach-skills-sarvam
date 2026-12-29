"""Exercise all three practice paths with synthetic local API responses."""
import json
import sys
from playwright.sync_api import sync_playwright

site = sys.argv[1].rstrip("/")
question = "When would you roll back?"
first = "I would roll back."
added = "Check p95 after five minutes."


def run(browser, mode, width, theme):
    requests, errors = [], []
    page = browser.new_page(viewport={"width":width,"height":700}, color_scheme=theme)
    page.set_default_timeout(15000)
    page.on("pageerror", lambda err: errors.append(str(err)))
    ref = {"interview":"Q3","document":"p.1","video":"02:15"}[mode]

    def respond(route):
        if "/api/studio" not in route.request.url:
            return route.fulfill(body="null",content_type="application/json")
        if route.request.url.endswith("/studio/room"):
            return route.fulfill(status=503,json={"error":"Tutor unavailable"})
        item = route.request.post_data_json
        requests.append(item)
        action = item["action"]
        if action == "scenario":
            output = {"question": f"{question} [{ref}]"}
            if mode == "interview":
                output["interview"] = {"ref":ref,"question":question,"answer":first}
        elif action == "hint":
            output = {"lesson": "How would you check that?"}
        else:
            retry = action == "retry"
            output = {"evidence":[first,None,added if retry else None], "score":67 if retry else 33,
                      "lesson":"Explain why.", "example":"Example", "rubricVersion":"practice.v1"}
        route.fulfill(json=output)

    page.route("https://**/*",lambda r: r.abort() if not r.request.url.startswith(site) else r.continue_())
    page.route("**/api/**",respond)
    page.add_init_script("sessionStorage.setItem('pc.lesson'," + json.dumps(json.dumps({
        "skill":"Deployments","interview":"fixture","turn":3,"day":-1
    })) + ")")
    route = {"interview":"lesson","document":"source=sample-doc-locks","video":"source=sample-vid-failover"}[mode]
    try:
        page.goto(site + "/learn?" + route,wait_until="commit",timeout=60000)
        page.get_by_role("button", name="Switch to chat").click(timeout=60000)
        page.locator(".thread button.citePill").first.click(timeout=60000)
        if mode != "interview":
            page.locator(".ideaRow.highlighted").wait_for()
            page.keyboard.press("Escape")
        if mode == "interview":
            page.get_by_role("button", name="Check this answer for practice").click()
        else:
            page.get_by_label("Your response").fill(first)
            page.get_by_role("button",name="Check my answer").click()
        page.get_by_text("Try the same question again",exact=True).wait_for()
        page.get_by_role("button",name="Get a hint").click()
        page.get_by_text("How would you check that?",exact=True).wait_for()
        page.get_by_label("Your response").fill(first + " " + added)
        page.get_by_role("button",name="Reassess").click()
        assert page.locator(".practicePair mark").inner_text() == added
        review, retry = [r for r in requests if r["action"] in ("review","retry")]
        assert review["question"] == retry["question"]
        assert review.get("sourcePacket") == retry.get("sourcePacket")
        assert not any(k in retry for k in ("previousAttempt","dialogue","studyContext"))
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not errors, errors
        print("Passed",mode,width,theme,flush=True)
    except Exception:
        print(errors, page.locator("body").inner_text()[:1000].encode("ascii","replace"))
        raise
    finally:
        page.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome")
    for size, theme in [(390,"dark"),(1440,"light")]:
        for mode in ["interview","document","video"]:
            run(browser, mode, size, theme)
    browser.close()
