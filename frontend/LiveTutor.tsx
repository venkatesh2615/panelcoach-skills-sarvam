import { useEffect, useRef, useState } from "react";
import { Room, RoomEvent, Track } from "livekit-client";
import { AudioLines, Mic, MicOff, PhoneOff } from "lucide-react";
import { api } from "./shared";
import { VoiceOrb, type OrbState } from "./VoiceHud";
import { QuizCard, type QuizPayload } from "./QuizCard";
import { MermaidDiagram, type DiagramPayload } from "./MermaidDiagram";
import { languageLabel } from "./languageLabels";
import { studyLanguages } from "../worker/languages.js";

function compactSource(src: any) {
  if (!src || !Array.isArray(src.chunks)) return null;
  return {
    storedId: src.storedId, version: src.version,
    kind: src.kind,
    title: String(src.title || "").slice(0, 120),
    meta: src.meta?.videoId ? { videoId: src.meta.videoId } : undefined,
    chunks: src.chunks.slice(0, 12).map((c: any) => ({
      ref: String(c?.ref || "").slice(0, 24),
      ...(typeof c?.startSec === "number" ? { startSec: c.startSec } : {}),
      text: String(c?.text || "").slice(0, 600),
    })),
  };
}

export function LiveTutor({
  config,
  initialHistory = [],
  onSyncHistory,
  onReady,
  onCite,
  onDocHighlight,
  onVideoSeek,
  onClose,
  onAssessment,
}: {
  config: any;
  initialHistory?: any[];
  onReady?: () => void;
  onSyncHistory?: (items: any[]) => void;
  onCite?: (ref: string) => void;
  onDocHighlight?: (info: { page_number: number; exact_quote: string; section_heading: string }) => void;
  onVideoSeek?: (sec: number, label: string, title: string, takeaway: string) => void;
  onClose: () => void;
  onAssessment: (m: any) => void;
}) {
  const [status, setStatus] = useState("Connecting…");
  const [muted, setMuted] = useState(false);
  const [speakerState, setSpeakerState] = useState<OrbState>("idle");
  const [activeLang, setActiveLang] = useState<string>(config.lang || "en-IN");
  const [messages, setMessages] = useState<any[]>(() => initialHistory.slice());
  const messagesRef = useRef<any[]>(messages);
  messagesRef.current = messages;

  const roomRef = useRef<Room | null>(null);
  const silenced = useRef(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [failed, setFailed] = useState(false);
  function silenceTutor(value: boolean) {
    silenced.current = value;
    roomRef.current?.remoteParticipants.forEach(p => p.setVolume(value ? 0 : 1));
  }
  const end = useRef<HTMLDivElement>(null);
  const learnerName = config.name?.trim() || "You";
  const learnerInitials = learnerName
    .split(/\s+/)
    .map((part: string) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  function finishAndSync() {
    onClose();
  }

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
    const timeout = window.setTimeout(
      () => fail("Tutor unavailable. Return to chat and try again."),
      60000,
    );
    function cleanup() {
      clearTimeout(timeout);
      closed = true;
      room.removeAllListeners();
      void room.disconnect();
      sounds.forEach((el) => el.remove());
    }
    function fail(text: string) {
      if (!closed) {
        cleanup();
        setFailed(true);
        setStatus(text);
      }
    }
    room.on(RoomEvent.AudioPlaybackStatusChanged, () => setAudioBlocked(!room.canPlaybackAudio));
    room.on(RoomEvent.TrackSubscribed, (track) => {
      if (track.kind === Track.Kind.Audio) {
        const el = track.attach();
        sounds.add(el);
        document.body.append(el);
      }
    });
    room.on(RoomEvent.Disconnected, () => fail("Call ended"));
    const norm = (s = "") =>
      s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    const sameTurn = (a: string, b: string) => {
      const na = norm(a),
        nb = norm(b);
      if (!na || !nb) return false;
      if (na === nb) return true;
      const n = Math.min(12, na.length, nb.length);
      return n >= 3 && na.slice(0, n) === nb.slice(0, n);
    };
    function mergeTranscript(
      old: any[],
      entry: { id: string; text: string; who: string },
      src: "stt" | "agent",
    ) {
      const next = [...old];
      let i = next.findIndex((m) => m.id === entry.id || m.ids?.includes(entry.id));
      if (i < 0) {
        for (let k = next.length - 1, seen = 0; k >= initialHistory.length && seen < 3; k--) {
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
      const keepPrev =
        src === "stt" && prev.has?.agent && (prev.text || "").length >= entry.text.length;
      next[i] = {
        ...prev,
        text: keepPrev ? prev.text : entry.text,
        ids: prev.ids?.includes(entry.id)
          ? prev.ids
          : [...(prev.ids || [prev.id]), entry.id],
        has: { ...(prev.has || {}), [src]: true },
      };
      return next;
    }
    room.on(RoomEvent.TranscriptionReceived, (segments, speaker) => {
      setMessages((old) => {
        let next = old;
        for (const segment of segments) {
          if (!segment.text.trim()) continue;
          next = mergeTranscript(
            next,
            {
              id: segment.id,
              text: segment.text,
              who: speaker?.isLocal ? "You" : "Tutor",
            },
            "stt",
          );
        }
        return next;
      });
    });
    room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
      const speaker = speakers[0];
      if (silenced.current && !speakers.some(p => !p.isLocal)) silenceTutor(false);
      setStatus(
        speaker
          ? speaker.isLocal
            ? "Listening to you"
            : "Tutor speaking"
          : "Listening",
      );
      setSpeakerState(
        speaker ? (speaker.isLocal ? "listening" : "speaking") : "listening",
      );
    });
    room.on(RoomEvent.DataReceived, (bytes, from, _, topic) => {
      if (!from?.isAgent || topic !== "tutor") return;
      const m = JSON.parse(new TextDecoder().decode(bytes));
      if (m.type === "transcript")
        setMessages((old) => mergeTranscript(old, m, "agent"));
      if (m.type === "language" && m.lang) {
        setActiveLang(m.lang);
        setStatus(`Replying in ${m.label || m.lang}`);
      }
      if (m.type === "ready") {
        onReady?.();
        clearTimeout(timeout);
        setStatus("Listening");
        setSpeakerState("listening");
      }
      if (m.type === "ended") {
        setSpeakerState("idle");
        fail("Session complete");
      }
      if (m.type === "doc_highlight") {
        onDocHighlight?.(m);
        setMessages((old) => [
          ...old,
          { id: crypto.randomUUID(), who: "Tutor", text: `Highlighted p.${m.page_number}: "${m.exact_quote}"` },
        ]);
      }
      if (m.type === "yt_seek") {
        onVideoSeek?.(m.timestamp_seconds || 0, m.timestamp_label || "", m.chapter_title || "", m.key_takeaway || "");
        setMessages((old) => [
          ...old,
          { id: crypto.randomUUID(), who: "Tutor", text: `Jumped to [${m.timestamp_label}] ${m.chapter_title}: ${m.key_takeaway}` },
        ]);
      }
      if (["card", "quiz", "diagram", "evidence", "assessment", "resources"].includes(m.type)) {
        setMessages((old) => [
          ...old,
          { ...m, id: crypto.randomUUID(), who: "Tutor" },
        ]);
        if (m.type === "assessment") onAssessment(m);
      }
    });
    (async () => {
      const safePayload = {
        ...config,
        source: compactSource(config.source),
        dialogue: Array.isArray(config.dialogue) ? config.dialogue.slice(-8) : [],
        attempts: Array.isArray(config.attempts) ? config.attempts.slice(-2) : [],
      };
      const { url, jwt } = await api(
        "studio/room",
        safePayload,
        config.interview ? sessionStorage.getItem(config.interview) || "" : "",
      );
      if (closed) return;
      await room.connect(url, jwt);
      if (closed) {
        await room.disconnect();
        return;
      }
      await room.startAudio().catch(() => setAudioBlocked(true));
      if (closed) return;
      setAudioBlocked(!room.canPlaybackAudio);
      await room.localParticipant.setMicrophoneEnabled(true);
      if (!closed) setStatus("Waiting for tutor…");
    })().catch((err: any) => {
      const msg = String(err?.message || "");
      fail(
        msg && msg.length < 120
          ? msg
          : "Couldn’t start voice. Check microphone access and return to chat to retry.",
      );
    });
    return () => {
      onSyncHistory?.(messagesRef.current.slice(initialHistory.length));
      cleanup();
    };
  }, []);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [messages]);

  const orbState: OrbState =
    status.startsWith("Connecting") || status.startsWith("Waiting")
      ? "thinking"
      : status === "Call ended" || status === "Session complete" || muted
        ? "idle"
        : speakerState;

  return (
    <div
      className="liveTutorShell"
      data-role="tutor"
      style={{ display: "flex", flexDirection: "column", minHeight: 0, flex: 1 }}
    >
      <div className="thread liveThread" role="log" aria-label="Live coaching conversation">
        {messages.map((m) => (
          <div key={m.id} className={"message " + (m.who === "You" ? "mine user" : "tutor")}>
            <div className="speakerMeta">
              <span className="speakerAvatar" aria-hidden>
                {m.who === "You" ? learnerInitials : <AudioLines size={15} />}
              </span>
              <small>{m.who === "You" ? learnerName : "Sarvam Tutor"}</small>
            </div>
            {m.type === "quiz" && m.quiz ? (
              <QuizCard quiz={m.quiz as QuizPayload} onCite={onCite} />
            ) : m.type === "diagram" && m.diagram ? (
              <MermaidDiagram diagram={m.diagram as DiagramPayload} onCite={onCite} />
            ) : m.type === "evidence" && m.turn ? (
              <div className="evidenceBubble">
                <div className="evidenceHead">
                  <strong>Turn {m.turn.turn ?? m.turn.turn_number ?? ""}</strong>
                  {m.turn.speaker && <span>{m.turn.speaker}</span>}
                </div>
                {m.turn.question && <p className="evidenceQ">{m.turn.question}</p>}
                {m.turn.answer && <p className="evidenceA">{m.turn.answer}</p>}
              </div>
            ) : (
              <>
                <div>{m.text || m.title || m.lesson}</div>
                {m.points?.map((pt: string, i: number) => (
                  <p key={i}>{pt}</p>
                ))}
                {m.code && <pre>{m.code}</pre>}
                {m.links?.map((l: any) => (
                  <p key={l.url}>
                    <a href={l.url} target="_blank" rel="noreferrer">
                      {l.title}
                    </a>
                  </p>
                ))}
                {m.type === "assessment" && <strong>{m.score}% · Teach-back</strong>}
              </>
            )}
          </div>
        ))}
        <div ref={end} />
      </div>
      <div className="liveControls">
        <VoiceOrb
          state={orbState}
          tone="tutor"
          size="sm"
          onClick={finishAndSync}
          ariaLabel="End live voice session"
        />
        <span role="status">{muted ? "Mic muted" : status}</span>
        <span
          className="badge"
          title="Auto-matches your spoken language and stays on it until you switch"
        >
          {languageLabel((studyLanguages as Record<string, string>)[activeLang] || activeLang)}
        </span>
        {audioBlocked && !failed && <button onClick={() => void roomRef.current?.startAudio().catch(() => setAudioBlocked(true))}>Enable audio</button>}
        {speakerState === "speaking" && !failed && <button type="button" onClick={() => {
          silenceTutor(true);
          setStatus("Audio stopped · Speak to interrupt");
          setSpeakerState("listening");
        }}>Stop audio</button>}
        <button
          type="button"
          aria-pressed={muted}
          disabled={
            failed || status.startsWith("Connecting") ||
            status === "Call ended" ||
            status === "Session complete"
          }
          onClick={toggleMute}
        >
          {muted ? <MicOff size={16} /> : <Mic size={16} />}
          {muted ? "Unmute" : "Mute"}
        </button>
        <button onClick={finishAndSync} title="End voice and switch to chat">
          <PhoneOff size={16} /> Switch to chat
        </button>
      </div>
    </div>
  );
}
