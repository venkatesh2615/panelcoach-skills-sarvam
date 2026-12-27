import { useEffect, useRef, useState } from "react";
import { Room, RoomEvent, Track } from "livekit-client";
import { AudioLines, GitBranch, Mic, MicOff, PhoneOff } from "lucide-react";
import { api } from "./shared";
import { VoiceOrb, type OrbState } from "./VoiceHud";
import { TeachingDiagrams } from "./TeachingDiagrams";
import { languageLabel } from "./languageLabels";
import { studyLanguages } from "../worker/languages.js";

export function LiveTutor({ config, onClose, onAssessment }) {
  const [status, setStatus] = useState("Connecting…");
  const [muted, setMuted] = useState(false);
  const [speakerState, setSpeakerState] = useState<OrbState>("idle");
  const [showBoard, setShowBoard] = useState(false);
  const [activeLang, setActiveLang] = useState<string>(config.lang || "en-IN");
  const [messages, setMessages] = useState<any[]>([]);
  const roomRef = useRef<Room | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const learnerName = config.name?.trim() || "You";
  const learnerInitials = learnerName.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
  async function toggleMute() {
    const room = roomRef.current;
    if (!room || room.state !== "connected") return;
    const next = !muted;
    setMuted(next);
    try {
      await room.localParticipant.setMicrophoneEnabled(!next);
    } catch {
      setMuted(!next);
    }
  }
  useEffect(() => {
    const room = new Room();
    roomRef.current = room;
    const sounds = new Set<HTMLMediaElement>();
    let closed = false;
    const timeout = window.setTimeout(() => fail("Tutor unavailable. Return to chat and try again."), 60000);
    function cleanup() {
      clearTimeout(timeout);
      closed = true;
      room.removeAllListeners();
      void room.disconnect();
      sounds.forEach(el => el.remove());
    }
    function fail(text) { if (!closed) { cleanup(); setStatus(text); } }
    room.on(RoomEvent.TrackSubscribed, track => {
      if (track.kind === Track.Kind.Audio) {
        const el = track.attach(); sounds.add(el); document.body.append(el);
      }
    });
    room.on(RoomEvent.Disconnected, () => fail("Call ended"));
    const norm = (s = "") => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    const sameTurn = (a: string, b: string) => {
      const na = norm(a), nb = norm(b);
      if (!na || !nb) return false;
      if (na === nb) return true;
      const n = Math.min(12, na.length, nb.length);
      return n >= 3 && na.slice(0, n) === nb.slice(0, n);
    };
    function mergeTranscript(old: any[], entry: { id: string; text: string; who: string }, src: "stt" | "agent") {
      const next = [...old];
      let i = next.findIndex((m) => m.id === entry.id || m.ids?.includes(entry.id));
      if (i < 0) {
        for (let k = next.length - 1, seen = 0; k >= 0 && seen < 3; k--) {
          const m = next[k];
          if (m.who !== entry.who || m.type) continue;
          seen++;
          if (m.has?.[src]) continue;
          if (sameTurn(m.text || "", entry.text)) {
            i = k;
            break;
          }
        }
      }
      if (i < 0) {
        next.push({ ...entry, ids: [entry.id], has: { [src]: true } });
        return next;
      }
      const prev = next[i];
      const keepPrev = src === "stt" && prev.has?.agent && (prev.text || "").length >= entry.text.length;
      next[i] = {
        ...prev,
        text: keepPrev ? prev.text : entry.text,
        ids: prev.ids?.includes(entry.id) ? prev.ids : [...(prev.ids || [prev.id]), entry.id],
        has: { ...(prev.has || {}), [src]: true },
      };
      return next;
    }
    room.on(RoomEvent.TranscriptionReceived, (segments, speaker) => {
      setMessages(old => {
        let next = old;
        for (const segment of segments) {
          if (!segment.text.trim()) continue;
          next = mergeTranscript(next, { id: segment.id, text: segment.text, who: speaker?.isLocal ? "You" : "Tutor" }, "stt");
        }
        return next;
      });
    });
    room.on(RoomEvent.ActiveSpeakersChanged, speakers => {
      const speaker = speakers[0];
      setStatus(speaker ? speaker.isLocal ? "Listening to you" : "Tutor speaking" : "Listening");
      setSpeakerState(speaker ? (speaker.isLocal ? "listening" : "speaking") : "listening");
    });
    room.on(RoomEvent.DataReceived, (bytes, from, _, topic) => {
      if (!from?.isAgent || topic!=="tutor") return;
      const m = JSON.parse(new TextDecoder().decode(bytes));
      if (m.type === "transcript") setMessages(old => mergeTranscript(old, m, "agent"));
      if (m.type === "language" && m.lang) {
        setActiveLang(m.lang);
        setStatus(`Replying in ${m.label || m.lang}`);
      }
      if (m.type === "ready") { clearTimeout(timeout); setStatus("Listening"); setSpeakerState("listening"); }
      if (m.type === "ended") { setSpeakerState("idle"); fail("Session complete"); }
      if (["card","assessment","resources"].includes(m.type)) {
        setMessages(old=>[...old,{...m,id:crypto.randomUUID(),who:"Tutor"}]);
        if(m.type==="assessment") onAssessment(m);
      }
    });
    (async () => {
      const {url,jwt} = await api("studio/room",config,sessionStorage.getItem(config.interview)||"");
      if(closed) return;
      await room.connect(url,jwt);
      if(closed) { await room.disconnect(); return; }
      await room.startAudio();
      await room.localParticipant.setMicrophoneEnabled(true);
      if (!closed) setStatus("Waiting for tutor…");
    })().catch(()=>fail("Couldn’t start voice. Check microphone access and return to chat to retry."));
    return cleanup;
  }, []);
  useEffect(() => {
    end.current?.scrollIntoView({block:"nearest"});
  }, [messages]);
  const orbState: OrbState = status.startsWith("Connecting") || status.startsWith("Waiting")
    ? "thinking"
    : status === "Call ended" || status === "Session complete" || muted
      ? "idle"
      : speakerState;
  const initialDiagram = /sql|order|dedup/i.test(config.skill || "")
    ? "sql"
    : /api|idempot|pay|retry/i.test(config.skill || "")
      ? "idempotency"
      : "failover";
  return <div className="liveTutorShell" data-role="tutor" style={{ display: "flex", flexDirection: "column", minHeight: 0, flex: 1 }}>
    <div className="thread liveThread" role="log" aria-label="Live coaching conversation">
    {messages.map(m=><div key={m.id} className={"message "+(m.who==="You"?"mine user":"tutor")}>
      <div className="speakerMeta">
        <span className="speakerAvatar" aria-hidden>{m.who === "You" ? learnerInitials : <AudioLines size={15} />}</span>
        <small>{m.who === "You" ? learnerName : "Sarvam Tutor"}</small>
      </div>
      <div>{m.text || m.title || m.lesson}</div>{m.points?.map((p,i)=><p key={i}>{p}</p>)}{m.code && <pre>{m.code}</pre>}
      {m.links?.map(l=><p key={l.url}><a href={l.url} target="_blank" rel="noreferrer">{l.title}</a></p>)}
      {m.type==="assessment" && <strong>{m.score}% · Teach-back</strong>}</div>)}<div ref={end}/></div>
    {showBoard && (
      <div className="liveDiagramDrawer">
        <TeachingDiagrams initial={initialDiagram} compact />
      </div>
    )}
    <div className="liveControls">
      <VoiceOrb
        state={orbState}
        tone="tutor"
        size="sm"
        onClick={onClose}
        ariaLabel="End live voice session"
      />
      <span role="status">{muted ? "Mic muted" : status}</span>
      <span
        className="badge"
        title="Auto-matches your spoken language and stays on it until you switch"
      >
        {languageLabel((studyLanguages as Record<string, string>)[activeLang] || activeLang)}
      </span>
      <button type="button" aria-pressed={showBoard} onClick={() => setShowBoard((v) => !v)}>
        <GitBranch size={15}/>{showBoard ? "Hide diagram" : "Draw it"}
      </button>
      <button type="button" aria-pressed={muted} disabled={status.startsWith("Connecting") || status === "Call ended" || status === "Session complete"} onClick={toggleMute}>
        {muted ? <MicOff size={16}/> : <Mic size={16}/>}{muted ? "Unmute" : "Mute"}
      </button>
      <button onClick={onClose}><PhoneOff size={16}/> End voice</button>
    </div>
  </div>;
}

