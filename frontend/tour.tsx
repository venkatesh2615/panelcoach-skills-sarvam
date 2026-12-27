import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  AudioLines,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Hand,
  Mic,
  ShieldCheck,
  Sparkles,
  Volume2,
} from "lucide-react";
import { Brand, Face } from "./shared";
import { languageLabel } from "./languageLabels";
import { TeachingDiagrams } from "./TeachingDiagrams";
import { ProgressCardButton } from "./ProgressCard";
import "./tour.css";

const HANDOFF_CLIPS = [
  {
    id: "en",
    label: "English",
    speaker: "Vikram Rao · Platform Specialist",
    voice: "kalpit_en_edtech",
    src: "/tour-audio/en.mp3",
    quote:
      "Let me pitch in with one question. When replication lag rises during failover, how would you verify no orders are lost before promoting the standby?",
  },
  {
    id: "hi",
    label: "Hindi (हिन्दी)",
    speaker: "Amit Sinha · Engineering Lead",
    voice: "amit_hi_conversational",
    src: "/tour-audio/hi.mp3",
    quote:
      "मैं एक सवाल पूछना चाहूँगा। फ़ेलओवर के दौरान जब रेप्लिकेशन लैग बढ़ता है, तो स्टैंडबाय को प्रमोट करने से पहले आप कैसे सुनिश्चित करेंगे कि कोई ऑर्डर गुम न हो?",
  },
  {
    id: "ta",
    label: "Tamil (தமிழ்)",
    speaker: "Kavitha Raman · Technical Architect",
    voice: "gokul_ta_narration",
    src: "/tour-audio/ta.mp3",
    quote:
      "நான் ஒரு கேள்வி கேட்க விரும்புகிறேன். ஃபெயில்ஓவர் நேரத்தில் ரெப்ளிகேஷன் லேக் அதிகரித்தால், ஸ்டாண்ட்பையை இயக்குவதற்கு முன் ஆர்டர்கள் இழக்கப்படவில்லை என்பதை எப்படிச் சரிபார்ப்பீர்கள்?",
  },
  {
    id: "te",
    label: "Telugu (తెలుగు)",
    speaker: "Srinivas Rao · Cloud Specialist",
    voice: "dev_en_conversational",
    src: "/tour-audio/te.mp3",
    quote:
      "నేను ఒక ప్రశ్న అడగాలనుకుంటున్నాను. ఫెయిల్‌ఓవర్ సమయంలో రెప్లికేషన్ లాగ్ పెరిగితే, స్టాండ్‌బైని ప్రమోట్ చేసే ముందు ఆర్డర్లు కోల్పోలేదని మీరు ఎలా నిర్ధారిస్తారు?",
  },
];

const SAMPLE_TRANSLATIONS: [string, string, string][] = [
  ["as-IN", "Assamese", "আপুনি কেনেকৈ এটা ফলাফল পৰীক্ষা কৰে বুজাই দিয়ক।"],
  ["bn-IN", "Bengali", "আপনি কীভাবে একটি ফলাফল যাচাই করেন তা ব্যাখ্যা করুন।"],
  ["brx-IN", "Bodo", "नों माबोरै मोनसे फिथाइखौ फोरमान खालामो बेखौ फोरमाय।"],
  ["doi-IN", "Dogri", "ब्याख्या करो जे तुस कुसै नतीजे दी पुश्टी किʼयां करदियां ओ।"],
  ["gu-IN", "Gujarati", "તમે પરિણામની ચકાસણી કેવી રીતે કરો છો તે સમજાવો."],
  ["hi-IN", "Hindi", "समझाइए कि आप किसी परिणाम को कैसे सत्यापित करते हैं।"],
  ["kn-IN", "Kannada", "ನೀವು ಫಲಿತಾಂಶವನ್ನು ಹೇಗೆ ಪರಿಶೀಲಿಸುತ್ತೀರಿ ಎಂಬುದನ್ನು ವಿವರಿಸಿ."],
  ["ks-IN", "Kashmiri", "وضاحت کٔرِو زِ تُہۍ کِتھ پٲٹھۍ چھِو نتیجہٕچ تصدیق کران۔"],
  ["kok-IN", "Konkani", "तुमी निकाल कसो पडताळटात तें स्पश्ट करात."],
  ["mai-IN", "Maithili", "अहाँ परिणामक सत्यापन कोना करैत छी, स्पष्ट करू।"],
  ["ml-IN", "Malayalam", "ഒരു ഫലം നിങ്ങൾ എങ്ങനെ സ്ഥിരീകരിക്കുന്നു എന്ന് വിശദീകരിക്കുക."],
  ["mni-IN", "Manipuri", "ꯅꯍꯥꯛꯅ ꯃꯍꯩ ꯑꯃ ꯀꯔꯝꯅ ꯆꯨꯝꯂꯦ ꯍꯥꯏꯕꯗꯨ ꯇꯥꯛꯄꯤꯌꯨ꯫"],
  ["mr-IN", "Marathi", "तुम्ही निकाल कसा सत्यापित करता हे स्पष्ट करा."],
  ["ne-IN", "Nepali", "तपाईंले परिणाम कसरी प्रमाणित गर्नुहुन्छ व्याख्या गर्नुहोस्।"],
  ["od-IN", "Odia", "ଆପଣ କିପରି ଏକ ଫଳାଫଳ ଯାଞ୍ଚ କରନ୍ତି ବୁଝାନ୍ତୁ।"],
  ["pa-IN", "Punjabi", "ਸਮਝਾਓ ਕਿ ਤੁਸੀਂ ਕਿਸੇ ਨਤੀਜੇ ਦੀ ਤਸਦੀਕ ਕਿਵੇਂ ਕਰਦੇ ਹੋ।"],
  ["sa-IN", "Sanskrit", "परिणामं कथं प्रमाणीकरोति इति व्याचष्टु।"],
  ["sat-IN", "Santali", "ᱟᱢ ᱪᱮᱫ ᱞᱮᱠᱟᱛᱮ ᱢᱤᱫᱴᱟᱝ ᱚᱨᱡᱚᱢ ᱵᱤᱰᱟᱹᱣᱟᱢ ᱵᱤᱪᱷᱱᱟᱹᱣ ᱢᱮ ᱾"],
  ["sd-IN", "Sindhi", "समझाएयो त तव्हां नतीजो कीअं तस्दीक़ कंदा आहियो।"],
  ["ta-IN", "Tamil", "ஒரு முடிவை நீங்கள் எப்படிச் சரிபார்க்கிறீர்கள் என்பதை விளக்குங்கள்."],
  ["te-IN", "Telugu", "మీరు ఫలితాన్ని ఎలా ధృవీకరిస్తారో వివరించండి."],
  ["ur-IN", "Urdu", "وضاحت کریں کہ آپ کسی نتیجے کی تصدیق کیسے کرتے ہیں۔"],
];

const COMMANDS = [
  ["“Phir se bolo” / “Repeat”", "Repeat current panel question"],
  ["“Ruko” / “Dheere bolo” / “Clarify”", "Re-explain or simplify (panel + barge-in tutor)"],
  ["“Give me an example”", "Worked scenario button in Skill Studio"],
  ["“Draw it” / Visual diagrams", "5 interactive SVG engineering diagrams"],
  ["“Why did I lose marks?”", "Quote exact answer words & missing criterion"],
  ["“Show my improvement”", "Compare attempt 1 vs retry + PNG card"],
];

type EvalOut = {
  score: number;
  criteria: [boolean, boolean, boolean];
  source: "live-mcp" | "local-fallback";
  spans: (string | null)[];
};

function extractSpans(text: string): [string | null, string | null, string | null] {
  const sentences = text
    .split(/(?<=[.!?।;])\s+|,\s+(?:and\s+)?(?=(?:because|since|so that|verify|check|measure|count|test))/i)
    .map((s) => s.trim())
    .filter(Boolean);
  const used = new Set<number>();
  const pick = (re: RegExp) => {
    const idx = sentences.findIndex((s, i) => !used.has(i) && re.test(s));
    if (idx < 0) return null;
    used.add(idx);
    return sentences[idx];
  };
  const action = pick(/\b(fence|standby|restore|recover|promote|pause|reroute|match|idempotenc|unique|lock|constraint|transaction|key|dedup|rank|row_number|replica|queue|retry|atomic)\w*/i);
  const why = pick(/\b(because|since|lag|stale|missing|prevent|avoid|race|concurrent|simultaneous|duplicate|double|lose|loss|risk|conflict)\w*/i);
  const verify = pick(/\b(compare|verify|check|test|assert|count|measure|monitor|reconcil|load test|metric|log|canary)\w*/i);
  return [action, why, verify];
}

async function gradeInteractive(answer: string): Promise<EvalOut> {
  const spans = extractSpans(answer);
  try {
    const res = await fetch("/api/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "grade_teachback", arguments: { answer, evidence: spans } },
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const parsed = JSON.parse(data.result.content[0].text);
    const ev: (string | null)[] = parsed.evidence || [null, null, null];
    return {
      score: Number(parsed.score ?? 0),
      criteria: [Boolean(ev[0]), Boolean(ev[1]), Boolean(ev[2])],
      source: "live-mcp",
      spans: ev,
    };
  } catch {
    const score = Math.round((spans.filter(Boolean).length * 100) / 3);
    return { score, criteria: [Boolean(spans[0]), Boolean(spans[1]), Boolean(spans[2])], source: "local-fallback", spans };
  }
}

type BackstageTab = "diagrams" | "voices" | "dictate" | "langs" | "evals";

export function JudgeTour() {
  const [videoLang, setVideoLang] = useState<"en" | "hi">("en");
  const [backstageOpen, setBackstageOpen] = useState(false);
  const [tab, setTab] = useState<BackstageTab>("diagrams");
  const [clipId, setClipId] = useState("ta");
  const [playing, setPlaying] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const [showClean, setShowClean] = useState(true);
  const [langCode, setLangCode] = useState("ta-IN");
  const [ans1, setAns1] = useState("I would switch to the standby database.");
  const [ans2, setAns2] = useState(
    "Fence the old primary, check every paid ticket ID because stale lag drops writes, and verify with a canary query.",
  );
  const [res1, setRes1] = useState<EvalOut | null>(null);
  const [res2, setRes2] = useState<EvalOut | null>(null);
  const [grading, setGrading] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const clip = HANDOFF_CLIPS.find((c) => c.id === clipId) || HANDOFF_CLIPS[0];
  const langRow = SAMPLE_TRANSLATIONS.find(([c]) => c === langCode) || SAMPLE_TRANSLATIONS[0];

  useEffect(() => {
    if (location.hash === "#film") {
      videoRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    return () => audioRef.current?.pause();
  }, []);

  function playClip(src: string) {
    audioRef.current?.pause();
    setAudioError(false);
    const el = new Audio(src);
    audioRef.current = el;
    setPlaying(true);
    el.onended = () => setPlaying(false);
    void el.play().catch(() => {
      if (audioRef.current === el) {
        setPlaying(false);
        setAudioError(true);
      }
    });
  }

  async function runAttempt(which: 1 | 2) {
    setGrading(true);
    try {
      const out = await gradeInteractive(which === 1 ? ans1 : ans2);
      if (which === 1) setRes1(out);
      else setRes2(out);
    } finally {
      setGrading(false);
    }
  }

  const netGain = res1 && res2 ? res2.score - res1.score : null;
  const regression = res1 && res2 ? [0, 1, 2].some((i) => res1.criteria[i] && !res2.criteria[i]) : false;
  const videoSrc = videoLang === "hi" ? "/coach-story-hi.mp4?v=3" : "/coach-story.mp4?v=3";

  return (
    <div className="dark tourPage">
      <header>
        <Brand />
        <span className="badge">60s Story · Zero Login</span>
        <div className="row">
          <a href="/learn">Skill Studio</a>
          <a href="/admin">Admin ↗</a>
          <a className="button primary" href="/practice">
            Practise live <ArrowRight size={15} />
          </a>
        </div>
      </header>

      <main className="tourMain">
        {/* ZONE 1: WATCH (One crystal-clear animated story video) */}
        <section className="tourHeroSection" id="film">
          <div className="tourHeroHead">
            <div>
              <small>RESOLUTION 04 · LEARN A NEW SKILL</small>
              <h1>See the full PanelCoach loop in 60 seconds</h1>
              <p>
                One real database failover interview: specialist steps in via <strong>Sarvam Prism</strong>,
                the tutor draws the gap, and the learner proves she learned it on a new challenge.
              </p>
            </div>
            <div className="tourLangToggle" role="group" aria-label="Story video language">
              <button
                type="button"
                aria-pressed={videoLang === "en"}
                onClick={() => setVideoLang("en")}
              >
                English + Tamil
              </button>
              <button
                type="button"
                aria-pressed={videoLang === "hi"}
                onClick={() => setVideoLang("hi")}
              >
                हिन्दी (Hindi)
              </button>
            </div>
          </div>

          <div className="tourVideoFrame">
            <video
              key={videoSrc}
              ref={videoRef}
              controls
              playsInline
              preload="metadata"
              poster="/coach-poster.jpg?v=3"
              src={videoSrc}
            />
          </div>

          <div className="tourVideoBar">
            <div className="tourCastInline">
              <div className="tourMiniFaces">
                {["p0", "p1", "p3"].map((id) => (
                  <Face key={id} p={{ id }} size={32} />
                ))}
              </div>
              <span>Ananya (Lead) · Vikram (Specialist) · Arjun (Manager) — 4 real Bulbul v4 Flash voices</span>
            </div>
          </div>
        </section>

        {/* ZONE 2: TRY IT YOURSELF (Zero login, zero mic) */}
        <section className="tourTrySection" aria-labelledby="tryHeading">
          <div className="tourSectionHead">
            <div>
              <span className="tourTag">
                <Sparkles size={14} /> TRY IT NOW · NO LOGIN, NO MIC
              </span>
              <h2 id="tryHeading">Check your own answer structure live</h2>
            </div>
            <a className="button" href="/practice">
              <Mic size={15} /> Prefer voice? Start panel
            </a>
          </div>

          <div className="tourGrid2">
            <div className="tourCard">
              <small className="tourStepNum">ATTEMPT 1 · DATABASE FAILOVER</small>
              <h3>Your primary database fails after a customer pays. How do you protect paid orders?</h3>
              <textarea
                rows={3}
                value={ans1}
                disabled={grading}
                onChange={(e) => {
                  setAns1(e.target.value);
                  setRes1(null);
                  setRes2(null);
                }}
                aria-label="Attempt 1 answer"
              />
              <div className="row" style={{ marginTop: 10, gap: 10, flexWrap: "wrap" }}>
                <button className="primary" disabled={grading || !ans1.trim()} onClick={() => runAttempt(1)}>
                  Check my answer
                </button>
                {res1 && (
                  <small style={{ color: "#5eead4" }}>
                    {res1.score}% · {res1.source === "live-mcp" ? "live /api/mcp" : "local check"}
                  </small>
                )}
              </div>
              {res1 && (
                <div className="tourCriteria">
                  {["Concrete action", "Why it works", "How to verify"].map((lbl, i) => (
                    <div key={lbl} className={res1.criteria[i] ? "ok" : "miss"}>
                      {res1.criteria[i] ? "✓" : "○"} {lbl}
                      {res1.spans[i] ? ` — “${res1.spans[i]}”` : " — missing"}
                    </div>
                  ))}
                  <p className="tourCoachNote">
                    Tip: Fence the old primary, explain why lag risks dropping orders, and verify with order IDs or a canary check.
                  </p>
                </div>
              )}
            </div>

            <div className="tourCard highlight">
              <small className="tourStepNum ok">
                <CheckCircle2 size={13} style={{ display: "inline", marginRight: 5 }} />
                UNSEEN TRANSFER · RAILWAY TICKETS
              </small>
              <h3>After failover, how do you prove every paid ticket still has a confirmed seat?</h3>
              <textarea
                rows={3}
                value={ans2}
                disabled={grading}
                onChange={(e) => {
                  setAns2(e.target.value);
                  setRes2(null);
                }}
                aria-label="Unseen transfer answer"
              />
              <div className="row" style={{ marginTop: 10, gap: 10, flexWrap: "wrap" }}>
                <button className="primary" disabled={grading || !ans2.trim()} onClick={() => runAttempt(2)}>
                  Compare transfer
                </button>
                {res2 && (
                  <small style={{ color: "#6ee7b7" }}>
                    {res2.score}% · {res2.source === "live-mcp" ? "live /api/mcp" : "local check"}
                  </small>
                )}
              </div>
              {res2 && (
                <div className="tourCriteria">
                  {["Concrete action", "Why it works", "How to verify"].map((lbl, i) => (
                    <div key={lbl} className={res2.criteria[i] ? "ok" : "miss"}>
                      {res2.criteria[i] ? "✓" : "○"} {lbl}
                      {res2.spans[i] ? ` — “${res2.spans[i]}”` : " — missing"}
                    </div>
                  ))}
                  {netGain !== null && (
                    <p style={{ marginTop: 6, color: netGain > 0 ? "#6ee7b7" : "#fbbf24", fontWeight: 700 }}>
                      {res1?.score}% → {res2.score}% ({netGain >= 0 ? "+" : ""}
                      {netGain} pts{regression ? " · regression detected" : " · 0 regressions"})
                    </p>
                  )}
                  <div style={{ marginTop: 6 }}>
                    <ProgressCardButton
                      skill="Database Failover"
                      before={res1?.score ?? 33}
                      after={res2.score}
                      criteria={res2.criteria}
                      languages="English · live phrase check"
                      nextChallenge="Try live voice panel"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
          <p className="tourDisclaimer">
            Zero-login phrase check verifies answer structure via <code>POST /api/mcp</code> without charging LLM credits. For full semantic grading and voice coaching, open <a href="/learn">Skill Studio</a>.
          </p>
        </section>

        {/* ZONE 3: BACKSTAGE (Premchand-style collapsible technical proof for judges) */}
        <section className="tourBackstage">
          <button
            type="button"
            className="tourBackstageToggle"
            aria-expanded={backstageOpen}
            onClick={() => setBackstageOpen((v) => !v)}
          >
            <span>
              <ShieldCheck size={16} /> <strong>Backstage · Proof, Diagrams &amp; Sarvam Stack</strong>
              <small>For judges — 5 SVG diagrams, 4 voice clips, Dictate v1, 22 languages &amp; evals</small>
            </span>
            {backstageOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </button>

          {backstageOpen && (
            <div className="tourBackstageBody">
              <div className="tourSteps" role="tablist" aria-label="Backstage tabs">
                {([
                  ["diagrams", "SVG Diagrams"],
                  ["voices", "Voice Clips (4 langs)"],
                  ["dictate", "Dictate v1"],
                  ["langs", "22 Languages"],
                  ["evals", "Evals & 9 APIs"],
                ] as const).map(([id, label]) => (
                  <button
                    key={id}
                    role="tab"
                    aria-selected={tab === id}
                    className={tab === id ? "active" : ""}
                    onClick={() => setTab(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {tab === "diagrams" && (
                <div className="tourGrid2">
                  <div className="tourCard">
                    <span className="tourTag">5 INTERACTIVE WHITEBOARDS</span>
                    <h3>Click any node to inspect the trade-off</h3>
                    <TeachingDiagrams initial="failover" />
                  </div>
                  <div className="tourCard">
                    <span className="tourTag">SPEAK-TO-LEARN COMMANDS</span>
                    <h3>Natural voice commands during coaching</h3>
                    <ul className="tourList">
                      {COMMANDS.map(([cmd, desc]) => (
                        <li key={cmd}>
                          <b>{cmd}</b> — {desc}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {tab === "voices" && (
                <div className="tourCard">
                  <span className="tourTag">
                    <Hand size={14} /> REAL BULBUL V4 FLASH SPECIALIST CLIPS
                  </span>
                  <h3>Hear the same failover follow-up across 4 languages</h3>
                  <div className="tourLangPills" style={{ marginTop: 10 }}>
                    {HANDOFF_CLIPS.map((c) => (
                      <button
                        key={c.id}
                        aria-pressed={c.id === clipId}
                        onClick={() => {
                          setClipId(c.id);
                          playClip(c.src);
                        }}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                  <div className="tourSpeakerBox">
                    <small>{clip.speaker} · <code>{clip.voice}</code></small>
                    <p className="tourQuote" lang={clip.id}>{clip.quote}</p>
                    <button
                      style={{ marginTop: 10 }}
                      onClick={() => {
                        if (playing) {
                          audioRef.current?.pause();
                          setPlaying(false);
                        } else playClip(clip.src);
                      }}
                    >
                      <Volume2 size={15} /> {playing ? "Stop" : "Play clip"}
                    </button>
                    {audioError && <p role="alert">Audio unavailable in this browser.</p>}
                  </div>
                </div>
              )}

              {tab === "dictate" && (
                <div className="tourCard">
                  <span className="tourTag">
                    <Mic size={14} /> SARVAM DICTATE (dictate-v1-2026-11-11)
                  </span>
                  <h3>Removes fillers while preserving technical terms</h3>
                  <div className="tourLangPills" style={{ marginTop: 10 }}>
                    <button aria-pressed={!showClean} onClick={() => setShowClean(false)}>
                      Raw Saaras transcript
                    </button>
                    <button aria-pressed={showClean} onClick={() => setShowClean(true)}>
                      Cleaned Dictate v1 output
                    </button>
                  </div>
                  <div className="tourSpeakerBox">
                    <p className="tourQuote">
                      {showClean
                        ? "“Basically, I added a Postgres read replica to cut latency below 200 milliseconds.”"
                        : "“um, basically I added a Postgres read replica to cut latency below 200 milliseconds”"}
                    </p>
                  </div>
                </div>
              )}

              {tab === "langs" && (
                <div className="tourCard">
                  <span className="tourTag">
                    <AudioLines size={14} /> 11 VOICE + 22 TRANSLATE TARGETS
                  </span>
                  <h3>Click any of India’s 22 scheduled languages</h3>
                  <div className="tourLangGrid" style={{ marginTop: 10 }}>
                    {SAMPLE_TRANSLATIONS.map(([code, name]) => (
                      <button key={code} aria-pressed={langCode === code} onClick={() => setLangCode(code)}>
                        {name}
                      </button>
                    ))}
                  </div>
                  <div className="tourSpeakerBox" style={{ marginTop: 12 }}>
                    <small>{languageLabel(langRow[1])} · <code>{langRow[0]}</code></small>
                    <p className="tourQuote" style={{ fontSize: 20 }}>{langRow[2]}</p>
                  </div>
                </div>
              )}

              {tab === "evals" && (
                <div className="tourGrid2">
                  <div className="tourCard">
                    <span className="tourTag">REPRODUCIBLE BENCHMARKS</span>
                    <div className="tourMetrics">
                      <div><strong>83.5% → 38.0%</strong><small>WER → llm_wer (11 voice langs)</small></div>
                      <div><strong>100% / 93.2%</strong><small>Intent / Entity preservation</small></div>
                      <div><strong>22 / 22</strong><small>Scheduled languages NFC OK</small></div>
                      <div><strong>5 / 5 · 0 reg.</strong><small>Scripted teach-back pairs</small></div>
                    </div>
                    <p style={{ fontSize: 13 }}>
                      Raw judge anomalies (<code>te_sql_dedup</code>, <code>gu_cache_ttl</code>, <code>hi_k8s_probe</code>, <code>od_backup_check</code>)
                      are transparently disclosed in <code>evals/README.md</code>.
                    </p>
                  </div>
                  <div className="tourCard">
                    <span className="tourTag">9 LIVE APIS + DUBBING + OPTIONAL SAMVAAD</span>
                    <ul className="tourList">
                      <li><b>Sarvam 105B</b> — LangGraph panel &amp; tutor</li>
                      <li><b>Token Factory</b> — <code>gemma4</code> audit &amp; <code>embeddinggemma-2</code> JD match</li>
                      <li><b>Sarvam Prism</b> — 30% gap-probability handoff</li>
                      <li><b>Saaras v4 &amp; Bulbul v4 Flash</b> — streaming STT + mid-room voice swap</li>
                      <li><b>Dictate v1 &amp; Translate</b> — filler-free notes + 22 langs + 12 PDF scripts</li>
                      <li><b>Document AI &amp; Cowork MCP</b> — async PDF parse + live <code>/api/mcp</code></li>
                      <li><b>Dubbing &amp; Samvaad</b> — demo dubbing script + optional phone adapter</li>
                    </ul>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
