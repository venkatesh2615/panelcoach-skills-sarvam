"""Run one short paid voice smoke test and an anonymous admin save check."""
import sys
import base64
from pathlib import Path
from playwright.sync_api import sync_playwright

site = sys.argv[1].rstrip("/")
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome", args=[
        "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream",
        "--autoplay-policy=no-user-gesture-required"])
    page = browser.new_page(permissions=["microphone"], viewport={"width":1247,"height":585})
    page.on("pageerror", lambda err: print("Browser error",err.stack[:650],flush=True))
    if len(sys.argv)>2:
        page.add_init_script("""navigator.mediaDevices.getUserMedia=async()=>{
          const ctx=new AudioContext(), dest=ctx.createMediaStreamDestination();
          await ctx.resume();
          window.injectSpeech=async b64=>{
            const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
            const src=ctx.createBufferSource(); src.buffer=await ctx.decodeAudioData(bytes.buffer);
            src.connect(dest);src.start();
          };return dest.stream;
        }""")
    page.goto(site + "/admin/personas")
    page.get_by_role("button", name="Edit", exact=True).first.click()
    page.get_by_role("button", name="Save changes").click()
    page.get_by_role("heading", name="Save your changes").wait_for()
    page.get_by_role("button", name="Cancel", exact=True).click()
    print("Guest edits reach sign-in before submission", flush=True)
    page.goto(site + "/learn")
    page.get_by_label("Custom skill").fill("Python generators")
    page.get_by_label("Custom skill").press("Enter")
    page.get_by_role("button", name="Live voice", exact=True).click(timeout=30000)
    page.wait_for_function("document.querySelectorAll('audio').length > 0", timeout=60000)
    page.wait_for_function("Array.from(document.querySelectorAll('audio')).some(a=>!a.paused && a.currentTime>0.2)",timeout=30000)
    if len(sys.argv)>2:
        page.get_by_text("Tutor speaking",exact=True).wait_for(timeout=30000)
        page.evaluate("b64=>window.injectSpeech(b64)",base64.b64encode(Path(sys.argv[2]).read_bytes()).decode())
        try:
            page.locator(".thread .message.user").first.wait_for(timeout=30000)
        except Exception:
            print("Call status",page.locator(".liveControls").all_text_contents(),flush=True)
            raise
        page.wait_for_function("document.querySelector('.thread .message.user ~ .message.tutor')",timeout=45000)
        print("Spoke over the tutor, received the learner transcript and the next tutor reply",flush=True)
    page.locator(".thread .message").first.wait_for(timeout=60000)
    if "--screenshots" in sys.argv[3:]:
        page.screenshot(path="docs/voice-studio.jpg")
    page.get_by_role("button",name="End voice",exact=True).click()
    print("Live tutor delivered WebRTC audio and a transcript, then returned to chat")
    browser.close()

