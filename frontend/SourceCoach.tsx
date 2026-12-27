import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  FileText,
  Mic,
  PlaySquare,
  Square,
  Upload,
} from "lucide-react";
import { api, Brand } from "./shared";
import { useI18n } from "./i18n/I18nProvider";
import { LanguagePicker } from "./i18n/LanguagePicker";
import { voices } from "../worker/catalog.js";
import { studyLanguages } from "../worker/languages.js";
import { languageLabel } from "./languageLabels";
import { saveGuestSource, type SourcePacket } from "./sourceStore";
import { isSilentAudio } from "./sourceCommands";
import "./source-coach.css";

const LANG_KEYS = Object.keys(voices);

export function SourceCoach({ mode }: { mode: "document" | "video" }) {
  const { lang: uiLang, setLang: setUiLang, t } = useI18n();
  const isDoc = mode === "document";
  const [signedIn, setSignedIn] = useState<boolean>(false);
  const [tab, setTab] = useState<string>(isDoc ? "upload" : "youtube");
  const [lang, setLang] = useState(() => (LANG_KEYS.includes(uiLang) ? uiLang : "en-IN"));
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [consent, setConsent] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [packet, setPacket] = useState<SourcePacket | null>(null);
  const [reused, setReused] = useState(false);
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);

  useEffect(() => {
    if (LANG_KEYS.includes(uiLang)) setLang(uiLang);
  }, [uiLang]);

  useEffect(() => {
    api("learner/me", undefined, "")
      .then((me) => setSignedIn(Boolean(me)))
      .catch(() => setSignedIn(false));
    return () => {
      recorderRef.current?.stream.getTracks().forEach((t) => t.stop());
    };
  }, []);

  function finishPacket(p: SourcePacket & { reused?: boolean }) {
    setReused(Boolean(p.reused));
    setPacket(p);
    if (!signedIn) saveGuestSource(p);
    setBusy("");
    setError("");
  }

  function startCoaching(p: SourcePacket) {
    if (!signedIn) saveGuestSource(p);
    sessionStorage.setItem(
      "pc.lesson",
      JSON.stringify({
        skill: p.title,
        goal: `Explain key ideas from ${p.title} using exact citations (${p.kind === "video" ? "timestamps" : "pages"}).`,
        sourceId: p.id,
        sourceKind: p.kind,
        day: -1,
      }),
    );
    location.assign("/learn?source=" + encodeURIComponent(p.id));
  }

  async function handleDocUpload(file: File | null) {
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      setError("File exceeds 8 MB limit. Split the PDF or paste notes directly.");
      return;
    }
    if (!consent) {
      setError("Please confirm document processing consent first.");
      return;
    }
    setBusy("Reading pages with Sarvam Document AI…");
    setError("");
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("lang", lang);
      if (title.trim()) fd.set("title", title.trim());
      const res = await api("sources/document", fd);
      finishPacket(res);
    } catch (e: any) {
      setBusy("");
      setError(e.message || "Could not process document. Try pasting notes instead.");
    }
  }

  async function handleSaveNote(dictated = false) {
    if (text.trim().length < 20) {
      setError("Enter at least a short paragraph of notes (20+ characters).");
      return;
    }
    setBusy("Indexing study notes…");
    setError("");
    try {
      const res = await api("sources/note", {
        title: title.trim() || (dictated ? "Voice Note" : "Study Notes"),
        text: text.trim(),
        lang,
        dictated,
      });
      finishPacket(res);
    } catch (e: any) {
      setBusy("");
      setError(e.message || "Could not save note.");
    }
  }

  async function handleLoadYouTube() {
    if (!url.trim()) {
      setError("Paste a public YouTube link.");
      return;
    }
    setBusy("Fetching captions (with Gemini Lite audio fallback)…");
    setError("");
    try {
      const res = await fetch("/api/sources/video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim(), lang }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setBusy("");
        if (data?.title && !title) setTitle(data.title);
        setError(data?.reason || "Could not load this YouTube video. Paste its transcript or upload an .srt file.");
        if (data?.code === "VIDEO_NEEDS_TRANSCRIPT") setTab("transcript");
        return;
      }
      finishPacket(data);
    } catch {
      setBusy("");
      setError("Network error loading video. Paste its transcript or .srt file to continue.");
      setTab("transcript");
    }
  }

  async function handleSaveTranscript() {
    if (text.trim().length < 20) {
      setError("Paste a transcript or upload an .srt/.vtt file (20+ characters).");
      return;
    }
    setBusy("Building timestamped chapters…");
    setError("");
    try {
      const res = await api("sources/transcript", {
        title: title.trim() || "Lecture Transcript",
        url: url.trim(),
        text: text.trim(),
        lang,
        method: "Transcript / SRT",
      });
      finishPacket(res);
    } catch (e: any) {
      setBusy("");
      setError(e.message || "Could not parse transcript.");
    }
  }

  async function handleSrtFile(file: File | null) {
    if (!file) return;
    if (file.size > 400000) {
      setError("Transcript file is too large (max 400 KB).");
      return;
    }
    const content = await file.text();
    setText(content.slice(0, 40000));
    if (!title.trim()) setTitle(file.name.replace(/\.(srt|vtt|txt)$/i, ""));
    setError("");
  }

  async function handleAudioFile(file: File | null) {
    if (!file) return;
    if (file.size > 1800000) {
      setError("Audio clip must be under 1.8 MB (~90s). Trim it or paste a transcript.");
      return;
    }
    setBusy("Transcribing audio with Saaras v4…");
    setError("");
    try {
      const fd = new FormData();
      fd.set("file", file);
      const res = await api("studio", fd);
      if (!res?.transcript?.trim()) throw Error("No speech detected in audio.");
      setText(res.transcript);
      if (!title.trim()) setTitle(file.name.replace(/\.[^.]+$/, ""));
      setTab("transcript");
      setBusy("");
    } catch (e: any) {
      setBusy("");
      setError(e.message || "Could not transcribe audio.");
    }
  }

  async function toggleDictate() {
    if (recording) {
      recorderRef.current?.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      recorderRef.current = rec;
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        const type = chunks[0] instanceof Blob ? chunks[0].type || "audio/webm" : "audio/webm";
        const blob = new Blob(chunks, { type });
        if (await isSilentAudio(blob)) {
          setError("Didn’t catch any speech — move closer to the mic or type below.");
          return;
        }
        setBusy("Cleaning spoken note with Sarvam Dictate v1…");
        setError("");
        try {
          const fd = new FormData();
          fd.set("file", blob, "note." + (type.split(";")[0].split("/")[1] || "webm"));
          fd.set("mode", "dictate");
          fd.set("lang", lang);
          fd.set("skill", title || "Study note");
          const res = await api("studio", fd);
          if (!res?.transcript?.trim()) throw Error("Empty dictation");
          setText((prev) => (prev ? prev + "\n" : "") + res.transcript.trim());
          setBusy("");
        } catch (e: any) {
          setBusy("");
          setError(e.message || "Dictation failed. You can type or paste notes instead.");
        }
      };
      rec.start();
      setRecording(true);
      setError("");
    } catch {
      setError("Microphone access denied. Type or paste notes instead.");
    }
  }

  return (
    <div className="dark sourceCoachShell">
      <header>
        <Brand />
        <LanguagePicker />
        <a className="button" href="/learner">
          <ArrowLeft size={15} /> {t("source.backDashboard")}
        </a>
      </header>
      <main className="sourceCoachMain">
        <div className="sourceCoachCard">
          <div className="sourceCoachHead">
            <span className={"sourceCoachIcon " + (isDoc ? "amber" : "emerald")}>
              {isDoc ? <FileText size={20} /> : <PlaySquare size={20} />}
            </span>
            <div>
              <small>{isDoc ? t("dash.heroBadgeDoc") : t("dash.heroBadgeVideo")}</small>
              <h1>{isDoc ? t("source.docTitle") : t("source.videoTitle")}</h1>
            </div>
          </div>

          {!packet ? (
            <>
              <div className="sourceTabs" role="tablist">
                {isDoc ? (
                  <>
                    <button type="button" role="tab" aria-selected={tab === "upload"} onClick={() => { setTab("upload"); setError(""); }}>
                      {t("source.tabUpload")}
                    </button>
                    <button type="button" role="tab" aria-selected={tab === "paste"} onClick={() => { setTab("paste"); setError(""); }}>
                      {t("source.tabPaste")}
                    </button>
                    <button type="button" role="tab" aria-selected={tab === "dictate"} onClick={() => { setTab("dictate"); setError(""); }}>
                      {t("source.tabSpeak")}
                    </button>
                  </>
                ) : (
                  <>
                    <button type="button" role="tab" aria-selected={tab === "youtube"} onClick={() => { setTab("youtube"); setError(""); }}>
                      {t("source.tabYouTube")}
                    </button>
                    <button type="button" role="tab" aria-selected={tab === "transcript"} onClick={() => { setTab("transcript"); setError(""); }}>
                      {t("source.tabTranscript")}
                    </button>
                    <button type="button" role="tab" aria-selected={tab === "audio"} onClick={() => { setTab("audio"); setError(""); }}>
                      {t("source.tabAudio")}
                    </button>
                  </>
                )}
              </div>

              <div className="sourceMetaRow">
                <label>
                  {t("source.titleLabel")}
                  <input
                    maxLength={100}
                    placeholder={isDoc ? "e.g., Operating Systems Unit 2" : "e.g., Distributed Locks Lecture"}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </label>
                <label>
                  {t("source.studyLangLabel")}
                  <select value={lang} onChange={(e) => { setLang(e.target.value); setUiLang(e.target.value); }}>
                    {LANG_KEYS.map((code) => (
                      <option key={code} value={code}>
                        {languageLabel((studyLanguages as Record<string, string>)[code] || code)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {isDoc && tab === "upload" && (
                <div className="sourceDropZone">
                  <Upload size={26} />
                  <b>Drop PDF, PNG, or JPG (max 12 pages · 8 MB)</b>
                  <p>Extracted text is indexed by page (<code>p.1</code>, <code>p.2</code>, …) with cross-lingual search. Raw file is not stored.</p>
                  <label className="button primary" style={{ cursor: "pointer" }}>
                    Choose file
                    <input
                      type="file"
                      accept=".pdf,image/png,image/jpeg"
                      hidden
                      disabled={!!busy}
                      onChange={(e) => handleDocUpload(e.target.files?.[0] || null)}
                    />
                  </label>
                  <label className="sourceConsent">
                    <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                    Allow Sarvam Document AI to read this file for tutoring.
                  </label>
                </div>
              )}

              {isDoc && (tab === "paste" || tab === "dictate") && (
                <div className="sourceFormBlock">
                  {tab === "dictate" && (
                    <div className="row" style={{ gap: 10 }}>
                      <button type="button" className={recording ? "danger" : "primary"} disabled={!!busy} onClick={toggleDictate}>
                        {recording ? <><Square size={15} /> Stop recording</> : <><Mic size={15} /> Start speaking (Dictate v1)</>}
                      </button>
                      <small style={{ color: "#94a3b8" }}>
                        Clean filler-free dictation. Silence is skipped automatically.
                      </small>
                    </div>
                  )}
                  <textarea
                    rows={7}
                    maxLength={40000}
                    placeholder="Paste or dictate your notes, key concepts, or chapter text…"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                  />
                  <button
                    type="button"
                    className="primary"
                    disabled={!!busy || text.trim().length < 20}
                    onClick={() => handleSaveNote(tab === "dictate")}
                  >
                    Build Study Pack <ArrowRight size={15} />
                  </button>
                </div>
              )}

              {!isDoc && tab === "youtube" && (
                <div className="sourceFormBlock">
                  <label>
                    Public YouTube URL
                    <input
                      type="url"
                      placeholder="https://www.youtube.com/watch?v=..."
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                    />
                  </label>
                  <p className="sourceHint">
                    Uses public captions first, then Gemini Lite audio transcription (up to 60 min) if captions are unavailable.
                  </p>
                  <button type="button" className="primary" disabled={!!busy || !url.trim()} onClick={handleLoadYouTube}>
                    Load &amp; Index Lecture <ArrowRight size={15} />
                  </button>
                </div>
              )}

              {!isDoc && tab === "transcript" && (
                <div className="sourceFormBlock">
                  <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
                    <label className="button" style={{ cursor: "pointer" }}>
                      Upload .srt / .vtt / .txt
                      <input
                        type="file"
                        accept=".srt,.vtt,.txt"
                        hidden
                        onChange={(e) => handleSrtFile(e.target.files?.[0] || null)}
                      />
                    </label>
                    <input
                      style={{ flex: 1, minWidth: 220 }}
                      placeholder="Optional YouTube URL to link video player"
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                    />
                  </div>
                  <textarea
                    rows={7}
                    maxLength={40000}
                    placeholder="Paste lecture transcript or SRT/VTT captions…"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                  />
                  <button type="button" className="primary" disabled={!!busy || text.trim().length < 20} onClick={handleSaveTranscript}>
                    Build Timestamped Pack <ArrowRight size={15} />
                  </button>
                </div>
              )}

              {!isDoc && tab === "audio" && (
                <div className="sourceDropZone">
                  <Mic size={26} />
                  <b>Upload a short lecture clip (max 1.8 MB · ~90s)</b>
                  <p>Transcribed via Sarvam Saaras v4 in any of 11 voice languages.</p>
                  <label className="button primary" style={{ cursor: "pointer" }}>
                    Choose audio file
                    <input
                      type="file"
                      accept="audio/*"
                      hidden
                      disabled={!!busy}
                      onChange={(e) => handleAudioFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>
              )}

              {busy && <p className="sourceStatus" role="status">{busy}</p>}
              {error && <p className="sourceError" role="alert">{error}</p>}
            </>
          ) : (
            <div className="sourceReady">
              <div className="sourceReadyBanner">
                <b>{packet.title}</b>
                <span>
                  {packet.chunks.length} passages · {packet.meta?.ingestMethod || packet.kind}
                  {reused ? " · Reused existing index (₹0)" : ""}
                </span>
              </div>
              {packet.meta?.videoId && (
                <div className="sourceVideoPreview">
                  <iframe
                    src={`https://www.youtube-nocookie.com/embed/${packet.meta.videoId}`}
                    title={packet.title}
                    allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              )}
              <div className="sourceChunkPreview">
                {packet.chunks.slice(0, 6).map((c) => (
                  <div className="chunkRow" key={c.ref + c.text.slice(0, 12)}>
                    <span className="chunkRef">{c.ref}</span>
                    <p>{c.text.slice(0, 220)}{c.text.length > 220 ? "…" : ""}</p>
                  </div>
                ))}
              </div>
              <div className="row" style={{ gap: 10 }}>
                <button type="button" className="primary" onClick={() => startCoaching(packet)}>
                  Start coaching <ArrowRight size={15} />
                </button>
                <button type="button" onClick={() => setPacket(null)}>
                  Add another source
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
