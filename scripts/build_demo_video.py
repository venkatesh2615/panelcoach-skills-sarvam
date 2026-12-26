"""Automated 5-minute Sarvam PanelCoach live demo video generator.

Records real live workflows on https://sarvam-panelcoach.pages.dev via local Playwright,
synthesizes multi-voice narration & synthetic candidate speech via Sarvam Bulbul v4 Flash,
captures live WebRTC/HTMLAudio browser playback, and stitches everything with FFmpeg.

Usage:
  .venv\\Scripts\\python scripts\\build_demo_video.py --tts-only
  .venv\\Scripts\\python scripts\\build_demo_video.py --login
  .venv\\Scripts\\python scripts\\build_demo_video.py --chapter all --email you@example.com
  .venv\\Scripts\\python scripts\\build_demo_video.py --assemble
"""
from __future__ import annotations

import argparse
import base64
import json
import os
import shutil
import subprocess
import sys
import time
import wave
from dataclasses import dataclass
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

import truststore

truststore.inject_into_ssl()

import httpx
from dotenv import load_dotenv
from fpdf import FPDF
from playwright.sync_api import BrowserContext, Page, expect, sync_playwright

SITE_DEFAULT = "https://sarvam-panelcoach.pages.dev"
ROOT = Path(__file__).resolve().parents[1]
WORK_DIR = ROOT / ".local" / "demo_build"
ASSETS_DIR = WORK_DIR / "assets"
TTS_DIR = ASSETS_DIR / "tts"
TAKES_DIR = WORK_DIR / "takes"
PROFILE_DIR = ROOT / ".local" / "demo-chrome-profile"
STATE_FILE = WORK_DIR / "state.json"
FINAL_VIDEO = ROOT / "demo_sarvam_panelcoach_5min.mp4"

NARRATOR_SPEAKER = "kalpit_en_edtech"
CANDIDATE_SPEAKER = "ishita_en_customer"
CANDIDATE_NAME = "Priya Sharma"

CHAPTERS = [
    ("ch1", "01 · Vision & 11 Languages"),
    ("ch2", "02 · Admin & Invites"),
    ("ch3", "03 · Live 3-Panel Interview"),
    ("ch4", "04 · Rubric Scorecard & PDF"),
    ("ch5", "05 · Voice-to-Voice Tutor"),
]

NARRATION_LINES: dict[str, list[tuple[str, str]]] = {
    "ch1": [
        (
            "ch1_01",
            "Most learners prepare for technical interviews alone with static text bots, "
            "and freeze when three panelists cross-question them in real time.",
        ),
        (
            "ch1_02",
            "Millions across India also lack voice-first interview coaching in their own regional language. "
            "Sarvam PanelCoach solves Resolution zero four, Learn a New Skill.",
        ),
        (
            "ch1_03",
            "Built across six Sarvam AI products and eleven spoken languages, "
            "learners sign in with Google, enter as a guest, or configure panels in Admin.",
        ),
    ],
    "ch2": [
        (
            "ch2_01",
            "Inside the authenticated Admin workspace, mentors manage regional Indian interviewer personas "
            "and preview live Bulbul v4 Flash speakers.",
        ),
        (
            "ch2_02",
            "Here is Kavitha Raman's live Tamil voice preview.",
        ),
        (
            "ch2_03",
            "When scheduling an interview, admins order a three-person panel, customize weighted rubrics, "
            "and parse PDF job descriptions and resumes using Sarvam Document AI.",
        ),
        (
            "ch2_04",
            "Selecting Tamil study notes and email delivery dispatches a real time-gated invitation "
            "via Resend, open ten minutes before to fifteen minutes after start.",
        ),
        (
            "ch2_05",
            "In Reviews and Audits, Usage and Logs tracks every Sarvam model call, token count, "
            "latency, and INR cost down to full context snapshots.",
        ),
    ],
    "ch3": [
        (
            "ch3_01",
            "Joining the live invitation link validates camera, microphone, full-screen sharing, "
            "and network round-trip latency before entering the LiveKit room.",
        ),
        (
            "ch3_02",
            "Notice the live Mute mic toggle and real-time Saaras v4 streaming transcript "
            "as the candidate answers question one.",
        ),
        (
            "ch3_03",
            "While the lead asks question two, an asynchronous Sarvam 105B supervisor and "
            "Sarvam Prism classifier detect the failover gap and raise the specialist's hand for question three.",
        ),
        (
            "ch3_04",
            "On question three, Bulbul v4 Flash hot-swaps live to our specialist panelist "
            "to probe that exact reliability gap before ending the session.",
        ),
    ],
    "ch4": [
        (
            "ch4_01",
            "Completed sessions generate an evidence-backed scorecard with weighted rubric scores, "
            "coverage metrics, and verbatim candidate quotes.",
        ),
        (
            "ch4_02",
            "Sarvam Translate adds optional regional study notes in twenty-two Indian languages, "
            "alongside verified YouTube, Coursera, and NPTEL courses via Tavily and Serper.",
        ),
        (
            "ch4_03",
            "One click downloads the formatted PDF roadmap complete with translated seven-day drills "
            "and clickable learning links.",
        ),
    ],
    "ch5": [
        (
            "ch5_01",
            "From any priority skill gap, learners launch Sarvam Tutor preloaded with their interview turns, "
            "rubric criteria, and live Skill Check settings.",
        ),
        (
            "ch5_02",
            "Inside the LiveKit voice room, learners interrupt mid-sentence for clarification, "
            "review generated concept cards, and deliver an oral teach-back.",
        ),
        (
            "ch5_03",
            "Real-time reassessment updates the Learner Workspace Skills Radar and mastery history—closing "
            "the full loop for Sarvam Resolution zero four.",
        ),
    ],
}

CANDIDATE_LINES: dict[str, str] = {
    # Deliberately risky Kubernetes/CI-CD claim so Supervisor + Prism route N+2 handoff to Vikram Rao (p1)
    "cand_q1": (
        "Actually we just run the database inside one Kubernetes pod with zero readiness probes "
        "and auto-redeploy on every CI CD push, because restarting the container is faster than failover."
    ),
    "cand_q2": (
        "We used REST endpoints with standard JSON payloads and checked logs manually "
        "whenever a customer reported slower checkout response times."
    ),
    "cand_q3": (
        "To handle region failure, I would run health checks every ten seconds, "
        "promote a standby only when replication lag is under two hundred milliseconds, "
        "and verify zero data loss with checksums and synthetic canary traffic."
    ),
    "cand_tutor_barge": (
        "Sorry to interrupt, could you show me a visual concept card of why adding a basic replica "
        "still fails during a regional outage?"
    ),
    "cand_tutor_teachback": (
        "I will use Kubernetes readiness probes and CI CD gates to promote the standby only when replication lag is below two hundred milliseconds, "
        "because blind promotion risks data loss, and verify recovery with canary latency checks. Please score and save this teach-back."
    ),
    "cand_tutor_confirm": (
        "Yes, I give permission to score and save my answer: I will use Kubernetes readiness probes and CI CD gates to promote the standby only when replication lag is below two hundred milliseconds, "
        "because blind promotion risks data loss, and verify recovery with canary latency checks."
    ),
}

TAB_AUDIO_TAP_JS = r"""
(() => {
  if (window.__demoAudioInstalled) return;
  window.__demoAudioInstalled = true;
  const state = {
    ctx: null,
    dest: null,
    rec: null,
    chunks: [],
    tracks: new Set(),
    startedAt: performance.now(),
  };
  function ensure() {
    if (!state.ctx) {
      state.ctx = new AudioContext({ sampleRate: 48000 });
      state.dest = state.ctx.createMediaStreamDestination();
      const osc = state.ctx.createOscillator();
      const g = state.ctx.createGain();
      g.gain.value = 0.00001;
      osc.connect(g).connect(state.dest);
      osc.start();
      state.rec = new MediaRecorder(state.dest.stream, {
        mimeType: "audio/webm;codecs=opus",
        audioBitsPerSecond: 128000,
      });
      state.rec.ondataavailable = (e) => {
        if (e.data && e.data.size) state.chunks.push(e.data);
      };
      state.rec.start(200);
      state.startedAt = performance.now();
    }
    if (state.ctx.state === "suspended") state.ctx.resume().catch(() => {});
    return state;
  }
  function attachEl(el) {
    const s = ensure();
    try {
      if (el.srcObject instanceof MediaStream) {
        for (const tr of el.srcObject.getAudioTracks()) {
          if (!state.tracks.has(tr.id)) {
            state.tracks.add(tr.id);
            s.ctx.createMediaStreamSource(new MediaStream([tr])).connect(s.dest);
          }
        }
      }
    } catch {}
  }
  const origPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...args) {
    const s = ensure();
    attachEl(this);
    if (this.src && this.src.startsWith("data:audio/") && !this.__demoCaptured) {
      this.__demoCaptured = true;
      fetch(this.src)
        .then((r) => r.arrayBuffer())
        .then((buf) => s.ctx.decodeAudioData(buf))
        .then((decoded) => {
          const src = s.ctx.createBufferSource();
          src.buffer = decoded;
          src.connect(s.dest);
          src.start();
        })
        .catch(() => {});
    }
    return origPlay.apply(this, args);
  };
  setInterval(() => {
    for (const el of document.querySelectorAll("audio")) attachEl(el);
  }, 150);
  window.__ensureAudioTap = () => {
    const s = ensure();
    return s.startedAt;
  };
  window.__audioElapsedMs = () => (state.ctx ? performance.now() - state.startedAt : 0);
  window.__stopAudioTap = () =>
    new Promise((resolve) => {
      if (!state.rec || state.rec.state === "inactive") return resolve("");
      state.rec.onstop = () => {
        const blob = new Blob(state.chunks, { type: "audio/webm" });
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
        reader.readAsDataURL(blob);
      };
      state.rec.stop();
    });
})();
"""

VIRTUAL_MEDIA_JS = r"""
(() => {
  if (window.__virtualMediaInstalled) return;
  window.__virtualMediaInstalled = true;
  const sinks = [];
  window.__audioTracks = [];
  navigator.mediaDevices.getUserMedia = async (constraints = {}) => {
    const stream = new MediaStream();
    if (constraints && constraints.video) {
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 360;
      const ctx = canvas.getContext("2d");
      setInterval(() => {
        ctx.fillStyle = "#102836";
        ctx.fillRect(0, 0, 640, 360);
        ctx.fillStyle = "#1bb893";
        ctx.fillRect(24, 24, 10, 44);
        ctx.fillStyle = "#eaf4fc";
        ctx.font = "600 22px sans-serif";
        ctx.fillText("Synthetic Candidate Camera", 48, 52);
        ctx.font = "15px sans-serif";
        ctx.fillStyle = "#a5c3d6";
        ctx.fillText("Sarvam PanelCoach · Live Audio Pipeline", 48, 82);
      }, 120);
      for (const vt of canvas.captureStream(12).getVideoTracks()) {
        stream.addTrack(vt);
      }
    }
    if (!constraints || constraints.audio !== false) {
      const micCtx = new AudioContext();
      const micMix = micCtx.createMediaStreamDestination();
      const osc = micCtx.createOscillator();
      const g = micCtx.createGain();
      g.gain.value = 0.00001;
      osc.connect(g).connect(micMix);
      osc.start();
      const track = micMix.stream.getAudioTracks()[0];
      stream.addTrack(track);
      window.__audioTracks.push(track);
      sinks.push({ micCtx, micMix });
    }
    return stream;
  };
  window.say = async (b64) => {
    if (!sinks.length) await navigator.mediaDevices.getUserMedia({ audio: true });
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    let dur = 0;
    for (const s of sinks) {
      await s.micCtx.resume();
      const decoded = await s.micCtx.decodeAudioData(bytes.slice(0).buffer);
      dur = decoded.duration;
      const src = s.micCtx.createBufferSource();
      src.buffer = decoded;
      src.connect(s.micMix);
      src.start();
    }
    return dur;
  };
  document.documentElement.requestFullscreen = async () => {};
})();
"""


@dataclass
class AudioCue:
    path: str
    at_ms: int
    role: str  # "narrator" | "candidate"


def wav_duration(path: Path) -> float:
    with wave.open(str(path), "rb") as wf:
        return wf.getnframes() / float(wf.getframerate())


def synthesize_tts(force: bool = False) -> dict[str, dict[str, Any]]:
    TTS_DIR.mkdir(parents=True, exist_ok=True)
    key = os.environ["SARVAM_API_KEY"]
    manifest: dict[str, dict[str, Any]] = {}
    items: list[tuple[str, str, str]] = []
    for ch, lines in NARRATION_LINES.items():
        for cid, text in lines:
            items.append((cid, NARRATOR_SPEAKER, text))
    for cid, text in CANDIDATE_LINES.items():
        items.append((cid, CANDIDATE_SPEAKER, text))
    for cid, speaker, text in items:
        wav_path = TTS_DIR / f"{cid}.wav"
        if force or not wav_path.exists():
            res = httpx.post(
                "https://api.sarvam.ai/text-to-speech",
                headers={"api-subscription-key": key},
                json={
                    "model": "bulbul:v4-flash",
                    "speaker": speaker,
                    "target_language_code": "en-IN",
                    "text": text,
                },
                timeout=30,
            )
            res.raise_for_status()
            wav_path.write_bytes(base64.b64decode(res.json()["audios"][0]))
        dur = round(wav_duration(wav_path), 2)
        manifest[cid] = {"path": str(wav_path), "speaker": speaker, "duration": dur}
    (ASSETS_DIR / "tts_manifest.json").write_text(json.dumps(manifest, indent=2))
    return manifest


def create_synthetic_pdfs() -> tuple[Path, Path]:
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    jd_path = ASSETS_DIR / "synthetic_jd.pdf"
    resume_path = ASSETS_DIR / "synthetic_resume.pdf"

    jd = FPDF()
    jd.add_page()
    jd.set_font("Helvetica", "B", 16)
    jd.cell(0, 10, "Senior Cloud Architect (Synthetic Demo Role)", new_x="LMARGIN", new_y="NEXT")
    jd.set_font("Helvetica", "", 11)
    jd.multi_cell(
        0,
        6,
        "Responsibilities:\n"
        "- Architect active-active multi-region cloud services on Kubernetes and PostgreSQL.\n"
        "- Design automated failover runbooks, replication lag gates, and SLO telemetry.\n"
        "- Conduct capacity modeling, chaos drills, and zero-downtime migration verification.\n"
        "Requirements:\n"
        "- 8+ years designing distributed systems, failover strategies, and observability pipelines.\n"
        "- Strong trade-off communication across consistency, availability, and latency.",
    )
    jd.output(str(jd_path))

    res = FPDF()
    res.add_page()
    res.set_font("Helvetica", "B", 16)
    res.cell(0, 10, f"{CANDIDATE_NAME} - Synthetic Candidate Profile", new_x="LMARGIN", new_y="NEXT")
    res.set_font("Helvetica", "", 11)
    res.multi_cell(
        0,
        6,
        "Experience:\n"
        "- Backend Lead, DemoRetail Payments (2021-2026): Built checkout APIs serving 12k RPS.\n"
        "- Migrated monolithic database to primary plus read replica architecture.\n"
        "Learning Goal:\n"
        "- Practise explaining multi-region disaster recovery, replication lag thresholds, "
        "and measurable verification checks under panel questioning.",
    )
    res.output(str(resume_path))
    return jd_path, resume_path


def load_state() -> dict[str, Any]:
    if STATE_FILE.exists():
        return json.loads(STATE_FILE.read_text())
    return {}


def save_state(updates: dict[str, Any]) -> dict[str, Any]:
    WORK_DIR.mkdir(parents=True, exist_ok=True)
    state = load_state()
    state.update(updates)
    STATE_FILE.write_text(json.dumps(state, indent=2))
    return state


def launch_persistent(pw, take_dir: Path, record: bool = True) -> BrowserContext:
    PROFILE_DIR.mkdir(parents=True, exist_ok=True)
    take_dir.mkdir(parents=True, exist_ok=True)
    kwargs: dict[str, Any] = dict(
        user_data_dir=str(PROFILE_DIR),
        channel="chrome",
        headless=False,
        ignore_default_args=["--enable-automation"],
        args=[
            "--disable-blink-features=AutomationControlled",
            "--use-fake-device-for-media-stream",
            "--use-fake-ui-for-media-stream",
            "--auto-select-desktop-capture-source=Entire screen",
            "--autoplay-policy=no-user-gesture-required",
        ],
        viewport={"width": 1280, "height": 720},
        permissions=["microphone", "camera"],
        accept_downloads=True,
    )
    if record:
        kwargs["record_video_dir"] = str(take_dir)
        kwargs["record_video_size"] = {"width": 1280, "height": 720}
    return pw.chromium.launch_persistent_context(**kwargs)


def run_login(site: str) -> None:
    """Open genuine Chrome (zero automation flags) so Google OAuth works cleanly."""
    PROFILE_DIR.mkdir(parents=True, exist_ok=True)
    chrome = Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe")
    if not chrome.exists():
        chrome = Path(r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe")
    url = f"{site}/api/auth/google?workspace=admin"
    print(f"Launching genuine Chrome to {url}", flush=True)
    print("Sign in as SUPER_ADMIN_EMAIL, confirm /admin/reviews loads, then close that Chrome window.", flush=True)
    proc = subprocess.Popen(
        [
            str(chrome),
            f"--user-data-dir={PROFILE_DIR}",
            "--no-first-run",
            "--no-default-browser-check",
            url,
        ]
    )
    proc.wait()
    with sync_playwright() as pw:
        ctx = pw.chromium.launch_persistent_context(
            user_data_dir=str(PROFILE_DIR),
            channel="chrome",
            headless=True,
        )
        page = ctx.pages[0] if ctx.pages else ctx.new_page()
        page.goto(f"{site}/api/admin/session", wait_until="domcontentloaded")
        res = json.loads(page.locator("body").inner_text())
        ctx.close()
    if res.get("role") != "owner":
        raise RuntimeError(f"Expected owner role after login, got {res}. Please re-run --login.")
    print("Google Owner session verified and saved in persistent profile!", flush=True)


def finalize_take(
    page: Page,
    ctx: BrowserContext,
    take_dir: Path,
    cues: list[AudioCue],
    start_ms: int = 0,
    trim_end_ms: int | None = None,
    tab_audio_b64: str | None = None,
    extra_tab_audios: list[tuple[str, int]] | None = None,
) -> Path:
    vid = page.video
    b64 = tab_audio_b64 if tab_audio_b64 is not None else page.evaluate("window.__stopAudioTap()")
    tab_audios: list[dict[str, Any]] = []
    if extra_tab_audios:
        for path_str, at_ms in extra_tab_audios:
            tab_audios.append({"path": path_str, "at_ms": at_ms})
    if b64:
        tab_path = take_dir / "tab_audio.webm"
        tab_path.write_bytes(base64.b64decode(b64))
        tab_audios.append({"path": str(tab_path), "at_ms": 0 if not extra_tab_audios else int(extra_tab_audios[-1][1])})
    meta = {
        "cues": [{"path": c.path, "at_ms": c.at_ms, "role": c.role} for c in cues],
        "start_ms": start_ms,
        "trim_end_ms": trim_end_ms,
        "tab_audios": tab_audios,
    }
    (take_dir / "cues.json").write_text(json.dumps(meta, indent=2))
    ctx.close()
    raw_vid = Path(vid.path())
    dest_vid = take_dir / "video.webm"
    if raw_vid.exists() and raw_vid.resolve() != dest_vid.resolve():
        shutil.move(str(raw_vid), str(dest_vid))
    return dest_vid


def record_ch1(site: str, manifest: dict[str, Any]) -> None:
    """Record Chapter 1 signed-out landing page, 11-script wall, and real Google Auth trigger."""
    take_dir = TAKES_DIR / "ch1"
    if take_dir.exists():
        shutil.rmtree(take_dir)
    take_dir.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        # Clean incognito context so Chapter 1 always shows signed-out landing + real Google login click
        browser = pw.chromium.launch(
            channel="chrome",
            headless=False,
            ignore_default_args=["--enable-automation"],
            args=["--disable-blink-features=AutomationControlled", "--autoplay-policy=no-user-gesture-required"],
        )
        ctx = browser.new_context(
            viewport={"width": 1280, "height": 720},
            record_video_dir=str(take_dir),
            record_video_size={"width": 1280, "height": 720},
        )
        page_t0 = time.monotonic()
        page = ctx.new_page()
        page.set_default_timeout(25000)
        page.add_init_script(TAB_AUDIO_TAP_JS)
        page.goto(site, wait_until="networkidle")
        page.evaluate("window.__ensureAudioTap()")
        t0 = time.monotonic()
        start_ms = int((t0 - page_t0) * 1000)
        cues: list[AudioCue] = []

        def cue(cid: str):
            cues.append(AudioCue(manifest[cid]["path"], int((time.monotonic() - t0) * 1000), "narrator"))
            time.sleep(manifest[cid]["duration"] + 0.6)

        cue("ch1_01")
        page.locator(".languageWall").scroll_into_view_if_needed()
        page.locator("text=Continue as guest").hover()
        cue("ch1_02")
        page.locator("text=Admin workspace").hover()
        time.sleep(1.0)
        page.locator(".googleLogin").hover()
        cues.append(AudioCue(manifest["ch1_03"]["path"], int((time.monotonic() - t0) * 1000), "narrator"))
        time.sleep(4.5)
        b64 = page.evaluate("window.__stopAudioTap()")
        page.locator(".googleLogin").click()
        page.wait_for_url("https://accounts.google.com/**", timeout=20000)
        rem = max(2.5, manifest["ch1_03"]["duration"] - 3.5)
        time.sleep(rem)
        vid = page.video
        if b64:
            (take_dir / "tab_audio.webm").write_bytes(base64.b64decode(b64))
        (take_dir / "cues.json").write_text(
            json.dumps(
                {
                    "cues": [{"path": c.path, "at_ms": c.at_ms, "role": c.role} for c in cues],
                    "start_ms": start_ms,
                    "trim_end_ms": None,
                },
                indent=2,
            )
        )
        ctx.close()
        raw_vid = Path(vid.path())
        shutil.move(str(raw_vid), str(take_dir / "video.webm"))
        browser.close()
    print("Chapter 1 recorded successfully.", flush=True)


def record_ch2_setup(site: str, email: str, lang: str, manifest: dict[str, Any]) -> None:
    """Record Admin Personas + Bulbul Voice Preview + Custom Panel + Document AI + Email Invite."""
    jd_pdf, resume_pdf = create_synthetic_pdfs()
    take_dir = TAKES_DIR / "ch2_part1"
    if take_dir.exists():
        shutil.rmtree(take_dir)
    with sync_playwright() as pw:
        page_t0 = time.monotonic()
        ctx = launch_persistent(pw, take_dir, record=True)
        page = ctx.pages[0] if ctx.pages else ctx.new_page()
        page.set_default_timeout(30000)
        page.add_init_script(TAB_AUDIO_TAP_JS)
        page.goto(f"{site}/admin/personas", wait_until="networkidle")
        sess = page.evaluate("async () => (await fetch('/api/admin/session')).json()")
        if sess.get("role") != "owner":
            ctx.close()
            raise RuntimeError(f"Admin owner sign-in required first (got role={sess.get('role')}). Run --login.")
        page.evaluate("window.__ensureAudioTap()")
        t0 = time.monotonic()
        start_ms = int((t0 - page_t0) * 1000)
        cues: list[AudioCue] = []

        def narrate(cid: str, action=None):
            cues.append(AudioCue(manifest[cid]["path"], int((time.monotonic() - t0) * 1000), "narrator"))
            if action:
                action()
            elapsed = time.monotonic() - (t0 + cues[-1].at_ms / 1000)
            wait_s = manifest[cid]["duration"] + 0.5 - elapsed
            if wait_s > 0:
                time.sleep(wait_s)

        page.get_by_text("Kavitha Raman", exact=True).wait_for()
        narrate("ch2_01", lambda: page.get_by_text("Kavitha Raman", exact=True).click())
        page.locator(".drawer").wait_for()
        narrate("ch2_02")
        page.locator(".drawer").get_by_role("button", name="Test voice").click()
        time.sleep(4.2)  # Live Tamil Bulbul audio plays cleanly with zero narrator overlap
        persona_b64 = page.evaluate("window.__stopAudioTap()")
        extra_audios: list[tuple[str, int]] = []
        if persona_b64:
            p_aud = take_dir / "persona_audio.webm"
            p_aud.write_bytes(base64.b64decode(persona_b64))
            extra_audios.append((str(p_aud), 0))

        page.goto(f"{site}/admin/interviews/new", wait_until="networkidle")
        page.get_by_role("button", name="Create custom role").click()
        page.locator("input[name=title]").fill("Senior Cloud Architect")
        # Upload JD PDF -> Sarvam Document AI
        page.locator(".doc").nth(0).get_by_role("button", name="Upload PDF").click()
        page.locator(".doc").nth(0).locator("input[type=file]").set_input_files(str(jd_pdf))
        narrate("ch2_03", lambda: page.locator("input[name=name]").fill(CANDIDATE_NAME))

        # Upload Resume PDF inside Learner background -> Sarvam Document AI
        page.locator(".doc").nth(1).get_by_role("button", name="Upload PDF").click()
        page.locator(".doc").nth(1).locator("input[type=file]").set_input_files(str(resume_pdf))

        page.locator("input[name=email]").fill(email)
        slot_dt = (datetime.now() + timedelta(minutes=1)).strftime("%Y-%m-%dT%H:%M")
        page.locator("input[name=scheduled]").fill(slot_dt)
        page.locator("select[name=coachingLanguage]").select_option(lang)

        # Wait for both Document AI parses to finish
        page.wait_for_function(
            "() => document.body.innerText.split('✓ Document AI').length >= 3",
            timeout=90000,
        )
        # Swap Panelist 3 to regional persona Kavitha Raman so all 5 voices in demo stay distinct
        page.locator("select[aria-label='Panelist 3']").select_option("regional-ta")
        # Scroll to panel order & weighted rubric briefly
        page.locator(".rubricHeading").scroll_into_view_if_needed()
        time.sleep(1.5)
        page.locator(".inviteSummary button.primary").scroll_into_view_if_needed()
        narrate("ch2_04", lambda: page.get_by_role("button", name="Send invitation").click())

        page.get_by_role("heading", name="Invitation sent").wait_for(timeout=30000)
        invite_url = page.locator("input[aria-label='Invitation link']").input_value()
        review_href = page.get_by_role("link", name="View interview").get_attribute("href")
        interview_id = review_href.split("/")[3]
        save_state({"invite_url": invite_url, "interview_id": interview_id, "lang": lang})
        time.sleep(2.5)
        finalize_take(page, ctx, take_dir, cues, start_ms=start_ms, tab_audio_b64="", extra_tab_audios=extra_audios)
    print(f"Chapter 2 Part 1 recorded. Invite created for interview {interview_id}.", flush=True)


def record_ch3_interview(site: str, manifest: dict[str, Any]) -> None:
    """Record live 3-panel interview via /practice (Q1 + Mute/Unmute + Q2 + N+2 Prism Hand-Off + Q3 Specialist + End)."""
    state = load_state()
    lang = state.get("lang", "ta-IN")
    take_dir = TAKES_DIR / "ch3"
    if take_dir.exists():
        shutil.rmtree(take_dir)
    with sync_playwright() as pw:
        page_t0 = time.monotonic()
        ctx = launch_persistent(pw, take_dir, record=True)
        page = ctx.pages[0] if ctx.pages else ctx.new_page()
        page.set_default_timeout(45000)
        page.add_init_script(TAB_AUDIO_TAP_JS)
        page.add_init_script(VIRTUAL_MEDIA_JS)
        page.goto(f"{site}/practice", wait_until="networkidle")
        page.locator("select[name=role]").select_option("cloud")
        page.locator("select[name=coachingLanguage]").select_option(lang)
        page.get_by_role("button", name="Upload PDF").click()
        page.locator("input[name=file]").set_input_files(str(ASSETS_DIR / "synthetic_resume.pdf"))
        page.locator("input[name=consent]").check()
        page.wait_for_timeout(400)
        page.get_by_role("button", name="Continue to device checks").click()
        page.wait_for_url("**/join/**", timeout=90000)
        page.get_by_role("button", name="Enable camera & microphone").wait_for()
        page.evaluate("window.__ensureAudioTap()")
        t0 = time.monotonic()
        start_ms = int((t0 - page_t0) * 1000)
        cues: list[AudioCue] = []

        # Lobby readiness checks
        cues.append(AudioCue(manifest["ch3_01"]["path"], int((time.monotonic() - t0) * 1000), "narrator"))
        page.get_by_role("button", name="Enable camera & microphone").click()
        page.get_by_role("button", name="Share entire screen").click()
        page.locator(".lobby-actions input[type=checkbox]").check()
        page.get_by_role("button", name="Accept rules & start AI panel interview").click()
        page.wait_for_url("**/interview/**", timeout=30000)
        interview_id = page.url.split("/")[-1]

        def wait_panel_done():
            try:
                page.locator(".panel.active .wave.moving").wait_for(timeout=8000)
            except Exception:
                pass
            deadline = time.monotonic() + 22.0
            quiet_since: float | None = None
            while time.monotonic() < deadline:
                active = page.locator(".panel.active .wave.moving").count() > 0
                if active:
                    quiet_since = None
                else:
                    if quiet_since is None:
                        quiet_since = time.monotonic()
                    elif time.monotonic() - quiet_since >= 1.8:
                        break
                time.sleep(0.2)

        # Wait for Question 1
        page.get_by_text("Question 1 /", exact=False).first.wait_for(timeout=95000)
        rem_q1 = manifest["ch3_01"]["duration"] + 0.5 - (time.monotonic() - t0 - cues[-1].at_ms / 1000)
        if rem_q1 > 0:
            time.sleep(rem_q1)
        wait_panel_done()

        def speak_cand(cid: str):
            b64 = base64.b64encode(Path(manifest[cid]["path"]).read_bytes()).decode()
            cues.append(AudioCue(manifest[cid]["path"], int((time.monotonic() - t0) * 1000), "candidate"))
            page.evaluate("b64 => window.say(b64)", b64)
            time.sleep(manifest[cid]["duration"] + 1.4)

        # Q1 Answer + Mute/Unmute demo + Submit
        speak_cand("cand_q1")
        page.wait_for_function(
            "() => (document.querySelector('.console p')?.innerText || '').trim().length > 15",
            timeout=20000,
        )
        cues.append(AudioCue(manifest["ch3_02"]["path"], int((time.monotonic() - t0) * 1000), "narrator"))
        page.get_by_role("button", name="Mute mic").click()
        page.get_by_role("button", name="Unmute mic").wait_for()
        time.sleep(2.2)
        page.get_by_role("button", name="Unmute mic").click()
        page.get_by_role("button", name="Mute mic").wait_for()
        wait_rem = manifest["ch3_02"]["duration"] + 0.4 - 2.2
        if wait_rem > 0:
            time.sleep(wait_rem)
        submit_btn = page.get_by_role("button", name="Submit answer")
        expect(submit_btn).to_be_enabled(timeout=20000)
        submit_btn.click()

        # Wait for Question 2 + let Ananya speak cleanly BEFORE narrator + verify HAND_APPROVED
        page.get_by_text("Question 2 /", exact=False).first.wait_for(timeout=60000)
        wait_panel_done()
        try:
            page.locator(".badge.raised").wait_for(timeout=20000)
        except Exception:
            ctx.close()
            raise RuntimeError("HAND_APPROVED did not trigger on Q2 for this run; retry take cleanly.")
        cues.append(AudioCue(manifest["ch3_03"]["path"], int((time.monotonic() - t0) * 1000), "narrator"))
        time.sleep(manifest["ch3_03"]["duration"] + 0.5)
        speak_cand("cand_q2")
        expect(submit_btn).to_be_enabled(timeout=20000)
        submit_btn.click()

        # Wait for Question 3 Live Voice Hot-Swap Intervention -> let Vikram speak cleanly FIRST
        page.get_by_text("Question 3 /", exact=False).first.wait_for(timeout=60000)
        page.locator(".coach").wait_for(timeout=15000)
        wait_panel_done()
        cues.append(AudioCue(manifest["ch3_04"]["path"], int((time.monotonic() - t0) * 1000), "narrator"))
        time.sleep(manifest["ch3_04"]["duration"] + 0.5)
        speak_cand("cand_q3")
        expect(submit_btn).to_be_enabled(timeout=20000)
        submit_btn.click()

        # Wait for Q4 transition, then End Interview immediately before Q4 audio plays
        page.get_by_text("Question 4 /", exact=False).first.wait_for(timeout=60000)
        page.get_by_role("button", name="End interview").click()
        time.sleep(4.0)
        trim_end_ms = int((time.monotonic() - t0) * 1000)
        page.get_by_role("button", name="Download Skill-Gap & Upskilling Roadmap (PDF)").wait_for(timeout=135000)
        ss = page.evaluate("() => Object.assign({}, sessionStorage)")
        save_state({"interview_id": interview_id, "complete_url": page.url, "session_storage": ss})
        finalize_take(page, ctx, take_dir, cues, start_ms=start_ms, trim_end_ms=trim_end_ms)
    print("Chapter 3 recorded successfully.", flush=True)


def record_ch2_audit(site: str, manifest: dict[str, Any]) -> None:
    """Record Chapter 2 Part 2: Reviews & Audits -> Usage & Logs -> Show Agent Timeline."""
    state = load_state()
    interview_id = state.get("interview_id")
    if not interview_id:
        raise RuntimeError("No interview_id in state.json.")
    take_dir = TAKES_DIR / "ch2_part2"
    if take_dir.exists():
        shutil.rmtree(take_dir)
    with sync_playwright() as pw:
        page_t0 = time.monotonic()
        ctx = launch_persistent(pw, take_dir, record=True)
        page = ctx.pages[0] if ctx.pages else ctx.new_page()
        page.set_default_timeout(25000)
        page.add_init_script(TAB_AUDIO_TAP_JS)
        page.goto(f"{site}/admin/reviews", wait_until="networkidle")
        page.evaluate("window.__ensureAudioTap()")
        t0 = time.monotonic()
        start_ms = int((t0 - page_t0) * 1000)
        cues: list[AudioCue] = [AudioCue(manifest["ch2_05"]["path"], 200, "narrator")]
        page.locator(f"a[href='/admin/interviews/{interview_id}/review']").first.click()
        page.get_by_role("button", name="Usage & logs").click()
        page.get_by_role("button", name="Show agent timeline", exact=False).click()
        page.locator(".timeline details summary").first.wait_for()
        page.locator(".timeline details summary").first.click()
        time.sleep(2.5)
        page.locator(".timeline details summary").nth(2).scroll_into_view_if_needed()
        rem = manifest["ch2_05"]["duration"] + 0.8 - (time.monotonic() - t0)
        if rem > 0:
            time.sleep(rem)
        finalize_take(page, ctx, take_dir, cues, start_ms=start_ms)
    print("Chapter 2 Part 2 (Audit timeline) recorded successfully.", flush=True)


def record_ch4_scorecard(site: str, manifest: dict[str, Any]) -> None:
    """Record Completion Scorecard, Answers, Translated Skills & Courses, and downloaded PDF."""
    state = load_state()
    complete_url = state.get("complete_url")
    if not complete_url:
        raise RuntimeError("No complete_url in state.json.")
    take_dir = TAKES_DIR / "ch4"
    if take_dir.exists():
        shutil.rmtree(take_dir)
    with sync_playwright() as pw:
        page_t0 = time.monotonic()
        ctx = launch_persistent(pw, take_dir, record=True)
        page = ctx.pages[0] if ctx.pages else ctx.new_page()
        page.set_default_timeout(30000)
        page.add_init_script(TAB_AUDIO_TAP_JS)
        if state.get("session_storage"):
            ss_json = json.dumps(state["session_storage"])
            page.add_init_script(
                f"(() => {{ if (location.origin === {json.dumps(site)}) {{ const s = {ss_json}; for (const [k,v] of Object.entries(s)) sessionStorage.setItem(k, v); }} }})();"
            )
        pdf_path = take_dir / "PanelCoach.pdf"

        def on_dl(dl):
            dl.save_as(str(pdf_path))

        page.on("download", on_dl)
        page.goto(complete_url, wait_until="networkidle")
        page.evaluate("window.__ensureAudioTap()")
        t0 = time.monotonic()
        start_ms = int((t0 - page_t0) * 1000)
        cues: list[AudioCue] = []

        page.get_by_role("button", name="Download Skill-Gap & Upskilling Roadmap (PDF)").wait_for(timeout=30000)
        cues.append(AudioCue(manifest["ch4_01"]["path"], int((time.monotonic() - t0) * 1000), "narrator"))
        time.sleep(4.0)
        page.get_by_role("button", name="Answers", exact=True).click()
        page.locator("details summary").first.click()
        time.sleep(max(1.5, manifest["ch4_01"]["duration"] - 4.5))

        cues.append(AudioCue(manifest["ch4_02"]["path"], int((time.monotonic() - t0) * 1000), "narrator"))
        page.get_by_role("button", name="Skills & courses", exact=True).click()
        time.sleep(2.5)
        page.locator("h2", has_text="Skills to practise next").scroll_into_view_if_needed()
        time.sleep(max(2.5, manifest["ch4_02"]["duration"] - 3.0))

        cues.append(AudioCue(manifest["ch4_03"]["path"], int((time.monotonic() - t0) * 1000), "narrator"))
        with page.expect_download():
            page.get_by_role("button", name="Download Skill-Gap & Upskilling Roadmap (PDF)").click()
        time.sleep(0.8)
        b64_tab = page.evaluate("window.__stopAudioTap()")
        page.goto(pdf_path.resolve().as_uri())
        time.sleep(2.0)
        page.mouse.move(640, 360)
        page.mouse.wheel(0, 750)
        time.sleep(2.0)
        page.mouse.wheel(0, 950)
        time.sleep(max(2.0, manifest["ch4_03"]["duration"] - 4.0))
        finalize_take(page, ctx, take_dir, cues, start_ms=start_ms, tab_audio_b64=b64_tab)
    print("Chapter 4 recorded successfully.", flush=True)


def ensure_skills_radar(site: str) -> None:
    """Complete up to 3 real paired drills on /learn so the Skills Radar renders in Chapter 5."""
    drills = [
        (
            "Python",
            "I would read the log file line by line with a generator so memory stays constant.",
            "I will stream lines lazily using a generator to keep memory O(1) regardless of file size, and verify by profiling peak RSS memory on both a 10 MB and a 1 GB input file.",
        ),
        (
            "System design",
            "I would add caching in front of the database to reduce read load.",
            "I will place a read-through Redis cache with short TTL and jittered invalidation to absorb read spikes without thundering herds, and verify cache hit rate and p99 latency under load tests.",
        ),
        (
            "SQL · Deduplication",
            "I would use ROW_NUMBER over order_id.",
            "I will partition by order_id ordered by updated_at DESC and keep rn = 1 so each order retains only its newest row deterministically, and verify by asserting zero duplicate order_ids and unchanged valid row counts.",
        ),
    ]
    with sync_playwright() as pw:
        ctx = pw.chromium.launch_persistent_context(user_data_dir=str(PROFILE_DIR), channel="chrome", headless=True)
        page = ctx.pages[0] if ctx.pages else ctx.new_page()
        page.set_default_timeout(45000)
        page.goto(f"{site}/api/learner/dashboard", wait_until="domcontentloaded")
        dash = json.loads(page.locator("body").inner_text())
        existing = {h.get("skill") for h in dash.get("history", []) if len(h.get("scores", [])) == 2}
        print(f"Existing paired skills for radar: {len(existing)} {sorted(existing)}", flush=True)
        for skill, a1, a2 in drills:
            if len(existing) >= 3:
                break
            if skill in existing:
                continue
            print(f"Completing real paired drill for {skill}...", flush=True)
            page.goto(f"{site}/learn", wait_until="networkidle")
            page.get_by_role("button", name=skill, exact=True).click()
            page.get_by_label("Your response").wait_for()
            page.get_by_label("Your response").fill(a1)
            btn1 = page.get_by_role("button", name="Check my answer", exact=True)
            expect(btn1).to_be_enabled(timeout=30000)
            btn1.click()
            page.get_by_text("First attempt ·", exact=False).wait_for(timeout=60000)
            page.get_by_label("Your response").fill(a2)
            btn2 = page.get_by_role("button", name="Reassess", exact=True)
            expect(btn2).to_be_enabled(timeout=30000)
            btn2.click()
            page.locator(".learningResult").wait_for(timeout=60000)
            time.sleep(1.5)
            existing.add(skill)
        ctx.close()


def record_ch5_tutor(site: str, manifest: dict[str, Any]) -> None:
    """Record Real-Time Voice Tutor (barge-in, concept card, teach-back) and Learner Skills Radar."""
    state = load_state()
    complete_url = state.get("complete_url")
    if not complete_url:
        raise RuntimeError("No complete_url in state.json.")
    take_dir = TAKES_DIR / "ch5"
    if take_dir.exists():
        shutil.rmtree(take_dir)
    with sync_playwright() as pw:
        page_t0 = time.monotonic()
        ctx = launch_persistent(pw, take_dir, record=True)
        try:
            page = ctx.pages[0] if ctx.pages else ctx.new_page()
            page.set_default_timeout(35000)
            page.add_init_script(TAB_AUDIO_TAP_JS)
            page.add_init_script(VIRTUAL_MEDIA_JS)
            if state.get("session_storage"):
                ss_json = json.dumps(state["session_storage"])
                page.add_init_script(
                    f"(() => {{ if (location.origin === {json.dumps(site)}) {{ const s = {ss_json}; for (const [k,v] of Object.entries(s)) sessionStorage.setItem(k, v); }} }})();"
                )
            page.goto(complete_url, wait_until="networkidle")
            page.evaluate("window.__ensureAudioTap()")
            t0 = time.monotonic()
            start_ms = int((t0 - page_t0) * 1000)
            cues: list[AudioCue] = []

            cues.append(AudioCue(manifest["ch5_01"]["path"], int((time.monotonic() - t0) * 1000), "narrator"))
            page.get_by_role("button", name="Learn with AI tutor", exact=False).first.click()
            page.wait_for_url("**/learn?lesson", timeout=20000)
            page.evaluate("window.__ensureAudioTap()")
            tutor_audio_at_ms = int((time.monotonic() - t0) * 1000)
            # Wait for initial /api/studio scenario check to finish before opening Voice
            page.wait_for_function(
                "() => !(document.querySelector('.voiceDock')?.innerText || '').includes('Building a practice')",
                timeout=30000,
            )
            dock_txt = page.locator(".voiceDock").inner_text().strip()
            if "limit reached" in dock_txt.lower():
                raise RuntimeError(f"/api/studio blocked: {dock_txt}")
            page.get_by_text("Tutor settings").click()
            rem1 = manifest["ch5_01"]["duration"] - (time.monotonic() - t0 - cues[-1].at_ms / 1000)
            if rem1 > 0:
                time.sleep(rem1)

            # Open Live Voice Tutor and narrate ch5_02 while LiveKit connects before Tutor audio begins
            page.get_by_role("button", name="Voice", exact=True).click()
            page.locator(".liveOrb").wait_for()
            cues.append(AudioCue(manifest["ch5_02"]["path"], int((time.monotonic() - t0) * 1000), "narrator"))
            deadline_aud = time.monotonic() + 60.0
            while time.monotonic() < deadline_aud:
                st_txt = page.locator(".liveControls [role=status]").inner_text().strip()
                if any(err in st_txt for err in ("Couldn’t start", "unavailable", "Call ended")):
                    raise RuntimeError(f"LiveTutor failed before audio started: {st_txt}")
                playing = page.evaluate(
                    "() => Array.from(document.querySelectorAll('audio')).some(a => !a.paused && a.currentTime > 0.2)"
                )
                if playing:
                    break
                time.sleep(0.3)
            else:
                raise RuntimeError("Timed out waiting for LiveTutor audio playback.")
            rem2 = manifest["ch5_02"]["duration"] - (time.monotonic() - t0 - cues[-1].at_ms / 1000)
            if rem2 > 0:
                time.sleep(rem2 + 0.3)

            # True mid-speech barge-in interruption while Tutor is speaking
            prev_tutor_count = page.locator(".liveThread .message.tutor").count()
            b64_barge = base64.b64encode(Path(manifest["cand_tutor_barge"]["path"]).read_bytes()).decode()
            cues.append(AudioCue(manifest["cand_tutor_barge"]["path"], int((time.monotonic() - t0) * 1000), "candidate"))
            page.evaluate("b64 => window.say(b64)", b64_barge)
            time.sleep(manifest["cand_tutor_barge"]["duration"] + 1.5)
            # Wait for substantive Tutor response (not just a short "Sure — let me" filler before tool call) and settle to Listening
            page.wait_for_function(
                f"""() => {{
                    const msgs = document.querySelectorAll('.liveThread .message.tutor');
                    if (msgs.length <= {prev_tutor_count}) return false;
                    const last = msgs[msgs.length - 1];
                    return !!document.querySelector('.liveThread pre') || (last.innerText || '').trim().length > 75;
                }}""",
                timeout=45000,
            )
            deadline_q = time.monotonic() + 25.0
            quiet_since = None
            while time.monotonic() < deadline_q:
                st = page.locator(".liveControls [role=status]").inner_text()
                if "Tutor speaking" in st:
                    quiet_since = None
                else:
                    if quiet_since is None:
                        quiet_since = time.monotonic()
                    elif time.monotonic() - quiet_since >= 2.2:
                        break
                time.sleep(0.25)

            # Deliver improved teach-back; handle Tutor's explicit permission prompt if asked
            tutor_before_tb = page.locator(".liveThread .message.tutor").count()
            b64_tb = base64.b64encode(Path(manifest["cand_tutor_teachback"]["path"]).read_bytes()).decode()
            cues.append(AudioCue(manifest["cand_tutor_teachback"]["path"], int((time.monotonic() - t0) * 1000), "candidate"))
            page.evaluate("b64 => window.say(b64)", b64_tb)
            time.sleep(manifest["cand_tutor_teachback"]["duration"] + 1.0)
            tb_loc = page.locator(".liveThread strong", has_text="Teach-back")
            deadline_perm = time.monotonic() + 28.0
            while time.monotonic() < deadline_perm:
                if tb_loc.count() > 0:
                    break
                if page.locator(".liveThread .message.tutor").count() > tutor_before_tb:
                    last_txt = page.locator(".liveThread .message.tutor").last.inner_text().lower()
                    if any(w in last_txt for w in ("permission", "include your", "next message", "go ahead")):
                        q_perm = None
                        for _ in range(40):
                            if tb_loc.count() > 0:
                                break
                            st_p = page.locator(".liveControls [role=status]").inner_text()
                            if "Tutor speaking" in st_p:
                                q_perm = None
                            else:
                                q_perm = q_perm or time.monotonic()
                                if time.monotonic() - q_perm >= 1.6:
                                    break
                            time.sleep(0.25)
                        if tb_loc.count() == 0:
                            b64_cf = base64.b64encode(Path(manifest["cand_tutor_confirm"]["path"]).read_bytes()).decode()
                            cues.append(AudioCue(manifest["cand_tutor_confirm"]["path"], int((time.monotonic() - t0) * 1000), "candidate"))
                            page.evaluate("b64 => window.say(b64)", b64_cf)
                            time.sleep(manifest["cand_tutor_confirm"]["duration"] + 1.0)
                        break
                time.sleep(0.3)
            tb_loc.wait_for(timeout=45000)
            time.sleep(2.5)

            page.get_by_role("button", name="End voice", exact=True).click()
            tutor_b64 = page.evaluate("window.__stopAudioTap()")
            extra_audios: list[tuple[str, int]] = []
            if tutor_b64:
                t_aud = take_dir / "tutor_audio.webm"
                t_aud.write_bytes(base64.b64decode(tutor_b64))
                extra_audios.append((str(t_aud), tutor_audio_at_ms))
            page.goto(f"{site}/learner", wait_until="networkidle")
            cues.append(AudioCue(manifest["ch5_03"]["path"], int((time.monotonic() - t0) * 1000), "narrator"))
            page.get_by_role("button", name="Skills", exact=True).click()
            page.locator("svg[aria-label='First attempt and reassessment by skill']").wait_for(timeout=15000)
            time.sleep(max(3.5, manifest["ch5_03"]["duration"] + 0.8))
            finalize_take(page, ctx, take_dir, cues, start_ms=start_ms, tab_audio_b64="", extra_tab_audios=extra_audios)
        finally:
            try:
                ctx.close()
            except Exception:
                pass
    print("Chapter 5 recorded successfully.", flush=True)


def render_take_clip(take_name: str, badge_title: str) -> Path:
    take_dir = TAKES_DIR / take_name
    vid = take_dir / "video.webm"
    tab_aud = take_dir / "tab_audio.webm"
    raw_meta = json.loads((take_dir / "cues.json").read_text())
    cues = raw_meta["cues"] if isinstance(raw_meta, dict) else raw_meta
    start_ms = int(raw_meta.get("start_ms") or 0) if isinstance(raw_meta, dict) else 0
    trim_end_ms = raw_meta.get("trim_end_ms") if isinstance(raw_meta, dict) else None
    tab_audios = raw_meta.get("tab_audios") if isinstance(raw_meta, dict) else None
    if tab_audios is None:
        tab_audios = [{"path": str(tab_aud), "at_ms": 0}] if tab_aud.exists() and tab_aud.stat().st_size > 1000 else []
    tab_audio_start_ms = raw_meta.get("tab_audio_start_ms") if isinstance(raw_meta, dict) else None
    tab_audio_end_ms = raw_meta.get("tab_audio_end_ms") if isinstance(raw_meta, dict) else None
    pad_end_ms = int(raw_meta.get("pad_end_ms") or 0) if isinstance(raw_meta, dict) else 0
    out_mp4 = take_dir / f"{take_name}_rendered.mp4"

    cmd = ["ffmpeg", "-y"]
    if start_ms > 200:
        cmd.extend(["-ss", f"{start_ms / 1000.0:.2f}"])
    cmd.extend(["-i", str(vid)])
    inputs = 1
    filter_parts: list[str] = []
    audio_labels: list[str] = []

    for tidx, ta in enumerate(tab_audios):
        tp = Path(ta["path"])
        if tp.exists() and tp.stat().st_size > 500:
            cmd.extend(["-i", str(tp)])
            tdelay = max(0, int(ta.get("at_ms", 0)))
            lbl = f"tab{tidx}"
            trim_flt = ""
            if tab_audio_start_ms:
                start_s = int(tab_audio_start_ms) / 1000.0
                fade_in_end = start_s + 0.35
                trim_flt += (
                    f",volume=0:enable='lt(t,{start_s:.2f})'"
                    f",afade=t=in:st={start_s:.2f}:d=0.35"
                )
            if tab_audio_end_ms:
                end_s = int(tab_audio_end_ms) / 1000.0
                fade_s = max(0.0, end_s - 0.30)
                trim_flt += f",atrim=0:{end_s:.2f},afade=t=out:st={fade_s:.2f}:d=0.30"
            filter_parts.append(
                f"[{inputs}:a]aformat=sample_rates=48000:channel_layouts=stereo{trim_flt},"
                f"adelay={tdelay}|{tdelay},volume=1.15[{lbl}]"
            )
            audio_labels.append(f"[{lbl}]")
            inputs += 1

    for idx, cue in enumerate(cues):
        cmd.extend(["-i", cue["path"]])
        delay = max(0, int(cue["at_ms"]))
        vol = "1.05" if cue["role"] == "narrator" else "1.0"
        lbl = f"cue{idx}"
        filter_parts.append(
            f"[{inputs}:a]aformat=sample_rates=48000:channel_layouts=stereo,"
            f"adelay={delay}|{delay},volume={vol}[{lbl}]"
        )
        audio_labels.append(f"[{lbl}]")
        inputs += 1

    if not audio_labels:
        filter_parts.append("anullsrc=r=48000:cl=stereo,apad[aout]")
    elif len(audio_labels) == 1:
        filter_parts.append(
            f"{audio_labels[0]}loudnorm=I=-16:TP=-1.5:LRA=11,"
            "aformat=sample_rates=48000:channel_layouts=stereo,apad[aout]"
        )
    else:
        joined = "".join(audio_labels)
        filter_parts.append(
            f"{joined}amix=inputs={len(audio_labels)}:duration=longest:dropout_transition=2:normalize=0,"
            "loudnorm=I=-16:TP=-1.5:LRA=11,aformat=sample_rates=48000:channel_layouts=stereo,apad[aout]"
        )

    safe_badge = badge_title.replace(":", r"\:").replace("'", r"\'")
    font_opt = "fontfile='C\\:/Windows/Fonts/arial.ttf':" if Path("C:/Windows/Fonts/arial.ttf").exists() else ""
    pad_flt = f",tpad=stop_mode=clone:stop_duration={pad_end_ms / 1000.0:.2f}" if pad_end_ms > 0 else ""
    vfilter = (
        "[0:v]scale=1280:720:force_original_aspect_ratio=decrease,"
        f"pad=1280:720:(ow-iw)/2:(oh-ih)/2,fps=30{pad_flt},"
        f"drawbox=x=24:y=654:w=390:h=42:color=#0d1c28@0.86:t=fill,"
        f"drawtext={font_opt}text='{safe_badge}':fontcolor=#56e4c1:fontsize=19:x=40:y=666[vout]"
    )
    filter_parts.append(vfilter)
    cmd.extend(
        [
            "-filter_complex",
            ";".join(filter_parts),
            "-map",
            "[vout]",
            "-map",
            "[aout]",
            "-c:v",
            "libx264",
            "-preset",
            "medium",
            "-crf",
            "20",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-ar",
            "48000",
            "-ac",
            "2",
            "-b:a",
            "160k",
            *(["-t", f"{trim_end_ms / 1000.0:.2f}"] if trim_end_ms else ["-shortest"]),
            str(out_mp4),
        ]
    )
    subprocess.run(cmd, check=True)
    return out_mp4


def assemble_final() -> None:
    segments = [
        ("ch1", "01 · Vision & 11 Languages"),
        ("ch2_part1", "02 · Admin & Invites"),
        ("ch2_part2", "02 · Admin & Invites"),
        ("ch3", "03 · Live 3-Panel Interview"),
        ("ch4", "04 · Rubric Scorecard & PDF"),
        ("ch5", "05 · Voice-to-Voice Tutor"),
    ]
    rendered = [render_take_clip(name, title) for name, title in segments]
    concat_file = WORK_DIR / "concat.txt"
    concat_file.write_text("".join(f"file '{p.as_posix()}'\n" for p in rendered))
    cmd = ["ffmpeg", "-y"]
    for p in rendered:
        cmd.extend(["-i", str(p)])
    streams = "".join(f"[{i}:v][{i}:a]" for i in range(len(rendered)))
    cmd.extend(
        [
            "-filter_complex",
            f"{streams}concat=n={len(rendered)}:v=1:a=1[v][a]",
            "-map",
            "[v]",
            "-map",
            "[a]",
            "-c:v",
            "libx264",
            "-preset",
            "medium",
            "-crf",
            "20",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-ar",
            "48000",
            "-ac",
            "2",
            "-b:a",
            "160k",
            "-movflags",
            "+faststart",
            str(FINAL_VIDEO),
        ]
    )
    subprocess.run(cmd, check=True)
    probe = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", str(FINAL_VIDEO)],
        text=True,
    ).strip()
    print(f"Final video assembled at {FINAL_VIDEO} (duration={float(probe):.1f}s)", flush=True)


def main() -> None:
    load_dotenv(ROOT / ".env")
    parser = argparse.ArgumentParser()
    parser.add_argument("--site", default=SITE_DEFAULT)
    parser.add_argument("--tts-only", action="store_true")
    parser.add_argument("--force-tts", action="store_true")
    parser.add_argument("--login", action="store_true")
    parser.add_argument("--chapter", choices=["1", "2a", "2b", "3", "4", "5", "all"])
    parser.add_argument("--email", default=os.environ.get("DEMO_INVITE_EMAIL", ""))
    parser.add_argument("--lang", default="ta-IN")
    parser.add_argument("--prep-radar", action="store_true")
    parser.add_argument("--assemble", action="store_true")
    args = parser.parse_args()

    manifest = synthesize_tts(force=args.force_tts)
    create_synthetic_pdfs()
    total_narr = sum(v["duration"] for k, v in manifest.items() if k.startswith("ch"))
    total_cand = sum(v["duration"] for k, v in manifest.items() if k.startswith("cand_"))
    print(f"TTS ready: narrator={total_narr:.1f}s across {len(manifest)-len(CANDIDATE_LINES)} clips, candidate={total_cand:.1f}s across {len(CANDIDATE_LINES)} clips.", flush=True)
    if args.tts_only:
        return
    if args.login:
        run_login(args.site)
        return
    if args.chapter in ("1", "all"):
        record_ch1(args.site, manifest)
    if args.chapter in ("2a", "all"):
        if not args.email:
            raise SystemExit("Pass --email <verified-recipient-email> for Chapter 2 email invitation.")
        record_ch2_setup(args.site, args.email, args.lang, manifest)
    if args.chapter in ("3", "all"):
        record_ch3_interview(args.site, manifest)
    if args.chapter in ("2b", "all"):
        record_ch2_audit(args.site, manifest)
    if args.chapter in ("4", "all"):
        record_ch4_scorecard(args.site, manifest)
    if args.prep_radar:
        ensure_skills_radar(args.site)
    if args.chapter in ("5", "all"):
        record_ch5_tutor(args.site, manifest)
    if args.assemble or args.chapter == "all":
        assemble_final()


if __name__ == "__main__":
    main()
