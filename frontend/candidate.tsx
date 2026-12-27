import { ThemePicker } from "./ThemePicker";
import AskAI from "./AskAI";
import {StudyLink} from "./studio"
import { Learning, Breakdown, Preparing } from "./learning";
import { useState, useEffect, useRef } from "react";
import { Room, RoomEvent, Track } from "livekit-client";
import {
  RoomContext,
  RoomAudioRenderer,
  StartAudio,
} from "@livekit/components-react";
import {
  Hand,
  Camera,
  Monitor,
  ShieldCheck,
  Download,
  ArrowRight,
  Mic,
  MicOff,
} from "lucide-react";
import { api, path, Brand, Face, Preview, Wave, download } from "./shared";
import { record } from "./record";
import {
  VoiceOrb,
  MilestoneStepper,
  PaceBadge,
  CoachingNudge,
  AgentTraceHud,
  AgentTraceDrawer,
  computePace,
  type OrbState,
  type TraceEntry,
} from "./VoiceHud";
const stop = (s) => s?.getTracks().forEach((t) => t.stop());
const alive = (s: MediaStream) =>
  !!s?.getAudioTracks().length && !!s.getVideoTracks().length && s.getTracks().every((t) => t.readyState === "live" && t.enabled && !t.muted);
const topic = "interview_control";
function Meter({ stream }) {
  const [n, set] = useState(0);
  useEffect(() => {
    const a = new AudioContext(),
      node = a.createAnalyser();
    a.createMediaStreamSource(stream).connect(node);
    const buf = new Uint8Array(node.frequencyBinCount);
    const t = setInterval(() => {
      node.getByteFrequencyData(buf);
      set((Math.max(...buf) / 255) * 100);
    }, 120);
    return () => {
      clearInterval(t);
      a.close();
    };
  }, [stream]);
  return <progress max="100" value={n} />;
}
export default function Candidate() {
  const [info, set] = useState<any>(),
    [cam, camera] = useState<MediaStream>(),
    [screen, share] = useState<MediaStream>(),
    [rtt, latency] = useState(0),
    [agree, accept] = useState(false),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [live, join] = useState(false),
    [complete, finish] = useState(path.endsWith("/complete")),
    [valid, ready] = useState(false);
  const [room] = useState(() => new Room()),
    session = useRef<any>(),
    endRecording = useRef<any>();
  async function probe() {
    try {
      const start = performance.now();
      await api("health");
      latency(Math.ceil(performance.now() - start));
    } catch {
      latency(-1);
    }
  }
  useEffect(() => {
    if (complete) return;
    if (!path.startsWith("/join/")) {
      fail("Reopen your invitation to enter the lobby.");
      return;
    }
    api("candidate/validate/" + path.split("/").pop())
      .then(set)
      .catch((e) => fail(e.message));
    probe();
  }, []);
  useEffect(() => {
    const t = setInterval(() => ready(alive(cam)), 250);
    return () => clearInterval(t);
  }, [cam, screen]);
  async function devices(display = false) {
    fail("");
    try {
      if (display) {
        const s = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: false,
        });
        if (s.getVideoTracks()[0].getSettings().displaySurface !== "monitor") {
          stop(s);
          throw Error("Select Entire Screen. A tab or window cannot be used.");
        }
        stop(screen);
        s.getVideoTracks()[0].onended = () => share(undefined);
        share(s);
      } else {
        const s = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true },
          video: true,
        });
        stop(cam);
        camera(s);
      }
    } catch (e) {
      fail(e.message);
    }
  }
  async function start() {
    wait(true);
    fail("");
    try {

      if (!alive(cam))
        throw Error("Restore the required devices.");
      const s = (session.current = await api(
        "candidate/livekit-token",
        {},
        info.token,
      ));
      sessionStorage.setItem(info.id, s.token);
      history.replaceState(null, "", "/interview/" + info.id);
      join(true);
    } catch (e) {
      fail(e.message);
      wait(false);
      if (document.fullscreenElement) document.exitFullscreen();
    }
  }
  async function close() {
    if (session.current.ending) return;
    session.current.ending = true;
    const saving = endRecording.current?.();
    stop(cam);
    stop(screen);
    if (document.fullscreenElement) document.exitFullscreen();
    await saving;
    await room.disconnect();
    history.replaceState(null, "", "/interview/" + info.id + "/complete");
    finish(true);
  }
  if (complete) return <Complete />;
  if (!info)
    return (
      <div className="dark">
        <header>
          <Brand />
        <ThemePicker />
        </header>
        <main>{error || "Validating your invitation…"}</main>
      </div>
    );
  return (
    <div className={live ? "dark liveRoom" : "dark"}>
      <header>
        <Brand />
        <ThemePicker />
        <b>
          {info.title} · {info.name}
        </b>
        {!live && !busy && <AskAI surface="lobby" token={info.token} record={info.id}/>}
        {info.recording && <span className="badge">Recording · 5 days</span>}
      </header>
      {live ? (
        <RoomContext.Provider value={room}>
          <RoomAudioRenderer />
          <StartAudio label="Enable audio" />
          <Studio
            {...{
              room,
              info,
              cam,
              screen,
              close,
              session,
              endRecording,
              valid,
            }}
          />
        </RoomContext.Provider>
      ) : (
        <main className="lobby">
          <div className="spread">
            <h1>Check your devices</h1>
          </div>
          <div className="lobby-grid">
            <div className="lobby-devices">
              <section>
                <h4>Live webcam preview</h4>
                {cam && (
                  <>
                    <Preview stream={cam} />
                    <Meter stream={cam} />
                  </>
                )}
                <button onClick={() => devices()}>
                  <Camera />
                  {cam
                    ? "Reconnect camera & mic"
                    : "Enable camera & microphone"}
                </button>
              </section>
              <section>
                <h4>Screen share (optional)</h4>
                {screen && <Preview stream={screen} />}
                <button
                  disabled={!navigator.mediaDevices?.getDisplayMedia}
                  onClick={() => devices(true)}
                >
                  <Monitor /> Share entire screen
                </button>
                {!navigator.mediaDevices?.getDisplayMedia && (
                  <p>
                    This browser can continue with camera and microphone.
                  </p>
                )}
              </section>
              <section className="spread lobby-network">
                Network round trip ·{" "}
                {rtt > 0 ? rtt + " ms" : "Checking connection"}
                <button onClick={probe}>Retest</button>
              </section>
              <section className="lobby-panel">
                <h4>Your interview panel</h4>
                <div className="roster">
                  {info.panel.map((p) => (
                    <div key={p.id}>
                      <Face p={p} />
                      <b>{p.name}</b>
                      <small>{p.role}</small>
                    </div>
                  ))}
                </div>
              </section>
            </div>
            <div>
              <section className="lobby-rules">
                <h4>Interview guidelines</h4>
                <p>
                  Stay visible and keep your microphone on. Screen sharing is optional. Switching tabs pauses the microphone.
                  Losing a required device ends the session.
                </p>
                <p>
                  Live audio is processed by LiveKit and Sarvam. Your answers
                  and feedback are stored for review.{" "}
                  {info.recording
                    ? "Composite audio and video expire after 5 days."
                    : "Camera and screen previews stay on this device."}
                </p>
              </section>
              <section className="lobby-checklist">
                <h4>Readiness checklist</h4>
                <div>
                  {[
                    [alive(cam), "Camera & microphone"],
                    [rtt > 0 && rtt < 1500, "Network RTT under 1.5 seconds"],
                    [agree, "Consent"],
                  ].map(([ok, t]) => (
                    <div className={"step " + (ok ? "ok" : "")} key={String(t)}>
                      {ok ? "✓" : "○"}　{t}
                    </div>
                  ))}
                </div>
              </section>
              <div className="lobby-actions">
                <label>
                  <input
                    type="checkbox"
                    checked={agree}
                    onChange={(e) => accept(e.target.checked)}
                  />{" "}
                  I accept the interview and proctoring rules above.
                </label>
                <p>
                  Pause to think whenever you need. Say “Submit answer” or press
                  Submit when you finish. Say “Please repeat” or “Please
                  clarify” for help.
                </p>
                <button
                  className="primary full"
                  aria-describedby="join-blocker"
                  disabled={!valid || !agree || rtt <= 0 || rtt >= 1500 || busy}
                  onClick={start}
                >
                  {busy ? "Joining…" : "Join interview"} <ArrowRight />
                </button>
                <small id="join-blocker" role="status">
                  {!valid ? "Enable the camera and microphone to join." :
                    rtt <= 0 || rtt >= 1500 ? "Check your connection and retry the network test." :
                    !agree ? "Accept the rules to join." : ""}
                </small>
                {error && <p role="alert">{error}</p>}
              </div>
            </div>
          </div>
        </main>
      )}
    </div>
  );
}
function Studio({
  room,
  info,
  cam,
  screen,
  close,
  session,
  endRecording,
  valid,
}) {
  const [hand, raise] = useState<any>(),
    [connected, connect] = useState(false),
    [finishing, finish] = useState(false),
    [active, speaker] = useState<any>({}),
    [text, transcript] = useState(""),
    [pending, setPending] = useState(""),
    [settled, setSettled] = useState(false),
    [notice, status] = useState("Connecting to LiveKit…"),
    [paused, pause] = useState(false),
    [micMuted, setMicMuted] = useState(false),
    [seconds, tick] = useState(0),
    [speaking, talk] = useState(false),
    [traceOpen, setTraceOpen] = useState(false),
    [handOpen, setHandOpen] = useState(false),
    [traceLog, setTraceLog] = useState<TraceEntry[]>([]),
    [nudge, setNudge] = useState<{ text: string; tone?: "teal" | "amber" } | null>(null);
  const micMutedRef = useRef(false);
  const turnStartRef = useRef<number | null>(null);
  const nudgeTimerRef = useRef<number | null>(null);
  const silenceNudgedTurn = useRef<number>(0);
  const pushTrace = (label: string, detail?: string, tone: TraceEntry["tone"] = "teal") => {
    const now = new Date();
    const at = `${String(now.getMinutes()).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`;
    setTraceLog((prev) => [...prev.slice(-24), { id: `${Date.now()}-${Math.random()}`, at, label, detail, tone }]);
  };
  const showNudge = (text: string, tone: "teal" | "amber" = "teal") => {
    if (nudgeTimerRef.current) window.clearTimeout(nudgeTimerRef.current);
    setNudge({ text, tone });
    nudgeTimerRef.current = window.setTimeout(() => setNudge(null), 9000);
  };
  useEffect(() => () => { if (nudgeTimerRef.current) window.clearTimeout(nudgeTimerRef.current); }, []);
  function toggleMute() {
    if (finishing) return;
    const next = !micMutedRef.current;
    micMutedRef.current = next;
    setMicMuted(next);
    const track = cam.getAudioTracks()[0];
    if (track)
      track.enabled = !next && !(document.hidden);
  }
  const send = (s: string) =>
    room.localParticipant.publishData(new TextEncoder().encode(s), {
      reliable: true,
      topic,
    });
  const transcriptBox = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const box = transcriptBox.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [text]);
  async function command(action: string) {
    if (!active.turn || pending || finishing) return;
    setPending(action);
    try {
      await send(action + ":" + active.turn);
    } catch {
      setPending("");
      status("Could not send. Please try again.");
    }
  }
  useEffect(() => {
    const s = session.current,
      started = Date.now();
    function flag(event) {
      api(
        "candidate/proctoring-chunk",
        { event, offset: (Date.now() - started) / 1000 },
        s.token,
      ).catch(() => status("Unable to log proctoring event"));
    }
    function check() {
      if (s.ending) return;
      const blocked = document.hidden;
      flag(
        document.hidden
          ? "TAB_HIDDEN"
          : "RESUMED",
      );
      pause(blocked);
      cam.getAudioTracks()[0].enabled = !blocked && !micMutedRef.current;
    }
    const lost = () => {
      if (!s.ending) {
        flag("DEVICE_STOPPED");
        send("END").catch(() => {});
        close();
      }
    };
    const tracks = cam.getTracks();
    for (const t of tracks) t.onended = lost;
    document.addEventListener("visibilitychange", check);

    const timer = setInterval(() => {
      const n = Math.round((Date.now() - started) / 1000);
      tick(n);
      if (
        s.turn &&
        !s.ending &&
        turnStartRef.current &&
        !micMutedRef.current &&
        silenceNudgedTurn.current !== s.turn &&
        Date.now() - turnStartRef.current >= 25000
      ) {
        silenceNudgedTurn.current = s.turn;
        showNudge("Take your time — lead with a concrete action, then why it works and how you would verify it.", "teal");
      }
      if (tracks.some((t) => t.readyState === "ended")) lost();
      if (n === 75 && !s.started)
        status(
          "The panel has not joined yet. Check the agent status or leave and retry.",
        );
    }, 1000);
    room.on(RoomEvent.ActiveSpeakersChanged, (a) =>
      talk(a.some((p) => !p.isLocal)),
    );
    room.on(RoomEvent.DataReceived, (bytes, participant, _, channel) => {
      if (channel !== topic || !participant) return;
      const m = JSON.parse(new TextDecoder().decode(bytes));
      if (m.type === "AGENT_TRACE") {
        pushTrace(m.label || "Agent", m.detail, m.tone || "teal");
      }
      if (m.type === "COACHING_NUDGE" && m.text) {
        showNudge(m.text, m.tone === "amber" ? "amber" : "teal");
      }
      if (m.type === "HAND_APPROVED") {
        raise(m);
        pushTrace(
          `Hand approved · ${m.name}`,
          `Q${m.due}${m.combined_score != null ? ` · ${Number(m.combined_score).toFixed(2)}/${Number(m.threshold ?? 0.8).toFixed(2)}` : ""}`,
          "amber",
        );
      }
      if (m.type === "PANEL_ACTIVE_SPEAKER") {
        connect(true);
        s.started = true;
        s.turn = m.turn;
        turnStartRef.current = Date.now();
        transcript("");
        setSettled(false);
        setPending("");
        speaker(m);
        pushTrace(
          m.is_intervention ? `Specialist · ${m.name}` : `Lead · ${m.name}`,
          `Q${m.turn} live`,
          m.is_intervention ? "amber" : "teal",
        );
        status(
          m.is_intervention ? "Raised hand · Intervening" : "Primary speaker",
        );
      }
      if (m.type === "TRANSCRIPT_UPDATE" && m.turn === s.turn) {
        transcript(m.text);
        setSettled(m.is_final);
        if (m.text?.trim()) silenceNudgedTurn.current = s.turn;
      }
      if (m.type === "COMMAND_PENDING" && m.turn === s.turn) {
        setPending(m.action);
        pushTrace("Command", `${m.action} on Q${m.turn}`, "slate");
        status(
          {
            SUBMIT: "Checking answer…",
            REPEAT: "Repeating question…",
            CLARIFY: "Rephrasing question…",
            SKIP: "Skipping question…",
          }[m.action],
        );
      }
      if (m.type === "TURN_READY" && m.turn === s.turn) {
        if (m.question) speaker((prev) => ({ ...prev, question: m.question }));
        setPending("");
        status(m.message);
      }
      if (m.type === "SUPERVISOR_NOTICE") {
        pushTrace("Supervisor", m.message, "amber");
        status(m.message);
      }
      if (m.type === "STATUS_UPDATE") {
        connect(true);
        pushTrace("Phase", m.phase, "emerald");
        status(m.phase);
        if (m.phase === "Evaluating") close();
      }
      if (m.type === "REPORT_READY") {
        pushTrace("Report ready", "PDF & learning roadmap delivered", "emerald");
        close();
      }
    });
    (async () => {
      try {
        if (info.recording)
          endRecording.current = record(room, cam, screen, s.token, () =>
            status("Recording upload failed"),
          );
        await room.connect(s.url, s.jwt);
        await room.localParticipant.publishTrack(cam.getAudioTracks()[0], {
          source: Track.Source.Microphone,
        });
        status("Waiting for your panel…");
      } catch (e) {
        status("Connection failed. " + e.message);
      }
    })();
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);

      room.removeAllListeners();
    };
  }, []);
  const totalQuota = info.panel.reduce((n, p) => n + p.quota, 0);
  const pace = computePace(text, turnStartRef.current);
  const orbState: OrbState =
    finishing || pending
      ? "thinking"
      : speaking
        ? "speaking"
        : connected && !micMuted && !paused
          ? "listening"
          : "idle";
  const roleTone = active.is_intervention ? "specialist" : "lead";
  return (
    <main className="studio" data-role={roleTone}>
      <div className="spread controls">
        <span className="badge">
          LIVE · {Math.floor(seconds / 60)}:
          {String(seconds % 60).padStart(2, "0")}
        </span>
        <b>{notice}</b>
        <span>
          Question {active.turn || "–"} / {totalQuota} + closing
        </span>
        <button
          className="danger"
          disabled={!connected || finishing}
          onClick={async () => {
            finish(true);
            cam.getAudioTracks()[0].enabled = false;
            try {
              await send("END");
            } catch {
              await close();
              return;
            }
            window.setTimeout(close, 8000);
          }}
        >
          End interview
        </button>
      </div>
      <MilestoneStepper
        currentTurn={active.turn || 0}
        totalQuota={totalQuota}
        isIntervention={Boolean(active.is_intervention)}
        connected={connected}
        right={
          <>
            <PaceBadge {...pace} />
            <AgentTraceHud
              entries={traceLog}
              open={traceOpen}
              onToggle={() => setTraceOpen((v) => !v)}
            />
          </>
        }
      />
      {traceOpen && (
        <AgentTraceDrawer
          entries={traceLog}
          onClose={() => setTraceOpen(false)}
        />
      )}
      {nudge && (
        <CoachingNudge
          text={nudge.text}
          tone={nudge.tone}
          onDismiss={() => setNudge(null)}
        />
      )}
      {finishing && (
        <div className="cover">
          <Preparing />
        </div>
      )}
      {active.is_intervention && (
        <div className="coach row">
          <Hand />
          Specialist Intervention: Reframing your answer for deeper technical
          clarity…
        </div>
      )}
      {hand && active.turn === hand.due - 1 && (
        <section className="handBanner" role="status">
          <div className="handBannerRow">
            <span className="handBannerText">
              <Hand size={13} aria-hidden />
              <b>{hand.name}</b> joins at <b>Q{hand.due}</b>
              {hand.topic ? ` · ${String(hand.topic).slice(0, 72)}` : ""}
              <span className="handModeTag">
                {hand.interview_mode === "guided" ? "Guided Demo" : "Adaptive Gate"}
              </span>
            </span>
            <button
              type="button"
              className="handWhyBtn"
              aria-expanded={handOpen}
              onClick={() => setHandOpen((v) => !v)}
            >
              {handOpen ? "Hide details" : "Why?"}
            </button>
          </div>
          {handOpen && (
            <div className="handPopover" role="dialog" aria-label="Specialist follow-up details">
              <div className="handPopoverHead">
                <b>Follow-up scheduled for Q{hand.due}</b>
                <button type="button" onClick={() => setHandOpen(false)} aria-label="Close details">
                  ×
                </button>
              </div>
              {hand.combined_score != null && (
                <p className="handScores">
                  Supervisor <b>{Number(hand.supervisor_score ?? 0).toFixed(2)}</b>
                  {hand.prism_probability != null ? (
                    <> · Prism <b>{Number(hand.prism_probability).toFixed(2)}</b></>
                  ) : null}
                  {" "}· Combined <b>{Number(hand.combined_score).toFixed(2)}</b> · Gate{" "}
                  <b>{Number(hand.threshold ?? 0.8).toFixed(2)}</b>
                </p>
              )}
              <p className="handExplain">
                {hand.interview_mode === "guided" && Number(hand.combined_score ?? 0) < Number(hand.threshold ?? 0.8)
                  ? `Guided demo scheduled ${hand.name} to demonstrate a specialist follow-up on ${hand.topic || `Q${hand.source_turn}`}.`
                  : `${hand.name} raised a hand to explore ${hand.topic || `your answer on Q${hand.source_turn}`} in more depth.`}
              </p>
            </div>
          )}
        </section>
      )}
      <div className="row answer-controls">
        <button
          type="button"
          aria-pressed={micMuted}
          disabled={finishing}
          onClick={toggleMute}
        >
          {micMuted ? <MicOff /> : <Mic />}
          {micMuted ? "Unmute mic" : "Mute mic"}
        </button>
        <button
          className="primary"
          disabled={
            !active.turn || !settled || !text.trim() || !!pending || finishing
          }
          onClick={() => command("SUBMIT")}
        >
          {pending === "SUBMIT" ? "Submitting…" : "Submit answer"}
        </button>
        <button
          disabled={!active.turn || !!pending}
          onClick={() => command("SKIP")}
        >
          Skip question
        </button>
        <small className="voiceHint">
          <b>
            Take your time. Say “Submit answer” or tap Submit when finished.
          </b>{" "}
          Say “Repeat the question”, “Please clarify” or “Skip question”.
        </small>
      </div>
      <div className="columns">
        {info.panel.map((p) => {
          const on = p.id === active.persona_id;
          const next =
            hand?.persona_id === p.id && active.turn === hand.due - 1;
          return (
            <section
              className={"panel " + (on ? "active" : next ? "queued" : "")}
              key={p.id}
            >
              {next && (
                <span role="status" className="badge raised">
                  <Hand /> Hand approved · Next at Q{hand.due}
                </span>
              )}
              {on && active.is_intervention && (
                <span className="badge">Raised hand · Intervening</span>
              )}
              <Face p={p} size={on ? 60 : 112} />
              <h2>{p.name}</h2>
              <p>{p.role}</p>
              <small>{p.skills}</small>
              {on ? (
                <>
                  <Wave active={speaking} />
                  <b>{active.question}</b>
                </>
              ) : (
                <p>
                  {next
                    ? "Following up on Q" + hand.source_turn
                    : "Listening · Waiting for turn"}
                </p>
              )}
            </section>
          );
        })}
      </div>
      <div className="console">
        <section>
          <div className="spread" style={{ gap: 12, marginBottom: 8, flexWrap: "wrap" }}>
            <h4 style={{ margin: 0 }}>Saaras v4 · Live transcript</h4>
            <VoiceOrb
              state={orbState}
              tone={roleTone}
              size="sm"
              label={
                orbState === "thinking"
                  ? "Thinking…"
                  : orbState === "speaking"
                    ? active.is_intervention
                      ? "Specialist speaking"
                      : "Interviewer speaking"
                    : orbState === "listening"
                      ? "Listening to you"
                      : "Standby"
              }
              sublabel={
                active.is_intervention
                  ? "Adaptive deep dive"
                  : connected
                    ? "Bulbul v4 + Saaras v4"
                    : "Connecting"
              }
            />
          </div>
          <p ref={transcriptBox}>
            {text ||
              "Speak to answer. Say “Repeat the question” or “Please clarify” for help."}
          </p>
          <small>
            {micMuted ? (
              <MicOff size={14} style={{ display: "inline" }} />
            ) : (
              <Mic size={14} style={{ display: "inline" }} />
            )}{" "}
            {micMuted
              ? "Mic muted"
              : text && !settled
                ? "Transcribing…"
                : "Listening"}{" "}
            · Five minutes of inactivity ends the session.
          </small>
        </section>
        <Preview stream={cam} />
      </div>
      {paused && !finishing && (
        <div className="cover">
          <section>
            <h2>Return to the interview tab</h2>
            <button
              onClick={() => pause(document.hidden)}
            >
              Return to interview
            </button>
          </section>
        </div>
      )}
    </main>
  );
}
function Complete() {
  const [view, showView] = useState("Scorecard");
  const id = location.pathname.split("/")[2];
  const [data, set] = useState<any>(),
    [error, fail] = useState("");
  useEffect(() => {
    let done = false;
    async function poll() {
      try {
        const d = await api(
          "candidate/report/" + id,
          undefined,
          sessionStorage.getItem(id),
        );
        if (!done && d.pdf) {
          done = true;
          const gap=d.report?.priorities?.[0]
          if(gap&&sessionStorage.getItem("pc.guest"))sessionStorage.setItem("pc.gap",JSON.stringify({interview:id,priorities:d.report.priorities,skill:gap.skill,goal:gap.study,days:d.report.drills,links:gap.resources||[],day:-1}))
          set(d);
          download(d.pdf);
        }
      } catch (e) {
        fail(e.message);
        done = true;
      }
    }
    poll();
    const timer = setInterval(() => {
      if (!done) poll();
    }, 4000);
    const later = setTimeout(
      () =>
        fail(
          "The report is delayed. The panel may have disconnected before evaluation.",
        ),
      120000,
    );
    return () => {
      done = true;
      clearTimeout(later);
      clearInterval(timer);
    };
  }, []);
  const r = data?.report;
  return (
    <div className="dark">
      <header>
        <Brand />
        <ThemePicker />
        <span className="badge">Interview ended</span>
        {r && <AskAI surface="report" record={id} token={sessionStorage.getItem(id)||""}/>}
      </header>
      <main className="results">
        {!r ? (
          <Preparing error={error} />
        ) : (
          <>
            <div className="spread">
              <h1>Your interview feedback &amp; learning plan</h1>
              <button className="primary" onClick={() => download(data.pdf)}>
                <Download />{" "}
                {r.drills
                  ? "Download Skill-Gap & Upskilling Roadmap (PDF)"
                  : "Download feedback (PDF)"}
              </button>
            </div>
            <nav className="reviewTabs" aria-label="Report sections">
              {[
                "Scorecard",
                "Answers",
                ...(r.drills ? ["Skills & courses", "7-day plan"] : []),
              ].map((k) => (
                <button
                  key={k}
                  aria-pressed={view === k}
                  onClick={() => showView(k)}
                >
                  {k}
                </button>
              ))}
            </nav>
            <div className="resultsFlow">
              {view === "Scorecard" && (
                <div>
                  <section>
                    <Breakdown r={r} />
                    <button onClick={()=>{sessionStorage.setItem("pc.link",id);location.assign(sessionStorage.getItem("pc.guest")?"/api/auth/google":"/learner")}}>Link to learner account</button>
                    <StudyLink r={r}/>
                  </section>
                  {r.panel.length > 0 && (
                    <section>
                      <h4>Panel feedback</h4>
                      {r.panel.map((p, i) => (
                        <article key={i}>
                          <b>
                            {p.name} · {p.score}/5
                          </b>
                          <p>{p.feedback}</p>
                        </article>
                      ))}
                    </section>
                  )}
                </div>
              )}
              {view === "Answers" && (
                <section>
                  <h4>Review your answers</h4>
                  {!r.turns.length && <p>No answers were submitted.</p>}
                  {r.turns.map((t, i) => (
                    <details key={i}>
                      <summary>
                        Q{i + 1} · {t.name} ·{" "}
                        {t.score == null ? "Not scored" : t.score + "/5"}
                      </summary>
                      <b>{t.question}</b>
                      {t.criterion != null && (
                        <small>{r.rubric?.[t.criterion]?.[0]}</small>
                      )}
                      <p>{t.answer}</p>
                      {t.feedback}
                    </details>
                  ))}
                </section>
              )}
              {view === "Skills & courses" && <Learning r={r} mode="skills" />}
              {view === "7-day plan" && <Learning r={r} mode="days" />}
            </div>
            <details>
              <summary>Preview PDF</summary>
              <iframe
                title="Feedback PDF"
                src={data.pdf + "#toolbar=0&view=FitH"}
              />
            </details>
          </>
        )}
        <a className="button" href="/">
          Return home
        </a>
      </main>
    </div>
  );
}
