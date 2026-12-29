import { ThemePicker } from "./ThemePicker";
import AskAI from "./AskAI";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  AudioLines,

  ChevronDown,
  ChevronUp,
  Hand,
  Mic, FileText, PlayCircle, UsersRound,
  ShieldCheck,
  Sparkles,
  Volume2,
} from "lucide-react";
import { Brand } from "./shared";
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
  const [backstageOpen, setBackstageOpen] = useState(false);
  const [tab, setTab] = useState<BackstageTab>("diagrams");
  const [clipId, setClipId] = useState("ta");
  const [playing, setPlaying] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const [showClean, setShowClean] = useState(true);
  const [langCode, setLangCode] = useState("ta-IN");
  const [ans1, setAns1] = useState("I would switch to the standby database.");
  const [ans2, setAns2] = useState("");
  const [res1, setRes1] = useState<EvalOut | null>(null);
  const [res2, setRes2] = useState<EvalOut | null>(null);
  const [grading, setGrading] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const clip = HANDOFF_CLIPS.find((c) => c.id === clipId) || HANDOFF_CLIPS[0];
  const langRow = SAMPLE_TRANSLATIONS.find(([c]) => c === langCode) || SAMPLE_TRANSLATIONS[0];

  useEffect(() => {
    if (location.hash === "#film") window.scrollTo(0, 0);
    return () => audioRef.current?.pause();
  }, []);

  function playClip(src: string) {
    videoRef.current?.pause();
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
  return (
    <div className="dark tourPage">
      <header>
        <Brand />
        <ThemePicker />
        <span className="badge">2:30 demo · No sign-in</span>
        <div className="row">
          <a href="/learn">Skill Studio</a>
          <a href="/admin">Admin ↗</a>
          <a className="button primary" href="/practice">
            Practise live <ArrowRight size={15} />
          </a>
        </div>
        <AskAI surface="tour"/>
      </header>

      <main className="tourMain">
        <section className="tourHeroSection" id="film">
          <div className="tourHeroHead">
            <div>
              <small>MULTILINGUAL AI TUTOR · 2 MIN 30 SEC</small>
              <h1>Three learners. Three ways to learn.</h1>
              <p>Follow Maya from interview to practice, explore a PDF in Tamil with Kavya and study a YouTube lecture in Hindi with Arjun.</p>
            </div>
          </div>
          <div className="tourVideoFrame">
            <video ref={videoRef} onPlay={() => { audioRef.current?.pause(); setPlaying(false); }} controls playsInline preload="metadata"
              aria-label="PanelCoach in 150 seconds" poster="/coach-poster.jpg?v=150" src="/panelcoach-150.mp4">
              <track kind="captions" src="/panelcoach-150.vtt" srcLang="en" label="English" />
            </video>
          </div>
          <nav className="filmChapters" aria-label="Jump to a demo chapter">
            {[[0,"Overview"],[15,"Panel"],[30,"Skill gap"],[60,"PDF · தமிழ்"],[90,"YouTube · हिन्दी"],[120,"Ask AI"],[135,"Progress"]].map(([time, title]) =>
              <button key={time} type="button" onClick={() => {
                const film = videoRef.current;
                if (!film) return;
                audioRef.current?.pause();
                film.currentTime = Number(time);
                void film.play().catch(() => {});
              }}>
                <span>{Math.floor(Number(time)/60)}:{String(Number(time)%60).padStart(2,"0")}</span> {title}
              </button>)}
          </nav>
        </section>

        <nav aria-label="Choose a learning path" className="tourPaths">
          <a href="/practice"><UsersRound/><span><strong>Practise an interview</strong><small>Find a skill gap and start a drill.</small></span><ArrowRight/></a>
          <a href="/docs/new"><FileText/><span><strong>Study a document</strong><small>Ask about a page or take a quiz.</small></span><ArrowRight/></a>
          <a href="/video/new"><PlayCircle/><span><strong>Explore a lecture</strong><small>Paste a YouTube link and ask by timestamp.</small></span><ArrowRight/></a>
        </nav>
        <details className="tourExercise">
          <summary>Try Maya’s interview question <small>Two short answers · No microphone needed</small></summary>
          <section className="tourTrySection" aria-labelledby="tryHeading">
          <div className="tourSectionHead">
            <div>
              <span className="tourTag">
                <Sparkles size={14} /> GUIDED PRACTICE
              </span>
              <h2 id="tryHeading">Can you explain how you’d check your fix?</h2>
            </div>
            <a className="button" href="/practice">
              <Mic size={15} /> Prefer voice? Start panel
            </a>
          </div>

          <div className="tourGrid2">
            <div className="tourCard">
              <small className="tourStepNum">1 · DATABASE FAILOVER</small>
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
                  <small style={{ color: "var(--pc-action)" }}>
                    {res1.score}% · {res1.source === "live-mcp" ? "structure check" : "local check"}
                  </small>
                )}
              </div>
              {res1 && (
                <div className="tourCriteria">
                  {["Concrete action", "Why it works", "How to verify"].map((lbl, i) => (
                    <div key={lbl} className={res1.criteria[i] ? "matched" : "miss"}>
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
              <small className="tourStepNum">

                2 · APPLY IT TO TRAIN TICKETS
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
                placeholder="What would you do, why, and how would you check it?"
                aria-label="Train ticket answer"
              />
              <div className="row" style={{ marginTop: 10, gap: 10, flexWrap: "wrap" }}>
                <button className="primary" disabled={grading || !res1 || !ans2.trim()} onClick={() => runAttempt(2)}>
                  Compare answers
                </button>
                {res2 && (
                  <small style={{ color: "var(--pc-action)" }}>
                    {res2.score}% · {res2.source === "live-mcp" ? "structure check" : "local check"}
                  </small>
                )}
              </div>
              {res2 && (
                <div className="tourCriteria">
                  {["Concrete action", "Why it works", "How to verify"].map((lbl, i) => (
                    <div key={lbl} className={res2.criteria[i] ? "matched" : "miss"}>
                      {res2.criteria[i] ? "✓" : "○"} {lbl}
                      {res2.spans[i] ? ` — “${res2.spans[i]}”` : " — missing"}
                    </div>
                  ))}
                  {netGain !== null && (
                    <p style={{ marginTop: 6, color: "var(--pc-text)", fontWeight: 700 }}>
                      {res1?.score}% → {res2.score}% ({netGain >= 0 ? "+" : ""}
                      {netGain} pts{regression ? " · a previous point is missing" : ""})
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
            Check the first answer before comparing. This exercise looks for an action, a reason and a way to verify it. It cannot judge technical correctness. For coaching, try <a href="/learn">Skill Studio</a>.
          </p>
        </section>

        </details>
        <section className="tourBackstage">
          <button
            type="button"
            className="tourBackstageToggle"
            aria-expanded={backstageOpen}
            onClick={() => { audioRef.current?.pause(); setPlaying(false); setBackstageOpen(v => !v); }}
          >
            <span>
              <ShieldCheck size={16} /> <strong>Explore tutor examples</strong>
              <small>Diagrams, voices, dictation and study languages</small>
            </span>
            {backstageOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </button>

          {backstageOpen && (
            <div className="tourBackstageBody">
              <div className="tourSteps" role="tablist" aria-label="Backstage tabs">
                {([
                  ["diagrams", "Diagrams"],
                  ["voices", "Voice Clips (4 langs)"],
                  ["dictate", "Dictate v1"],
                  ["langs", "22 Languages"],
                  ["evals", "Technical details"],
                ] as const).map(([id, label]) => (
                  <button
                    key={id}
                    role="tab"
                    aria-selected={tab === id}
                    className={tab === id ? "active" : ""}
                    onClick={() => { audioRef.current?.pause(); setPlaying(false); setTab(id); }}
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
                <p className="tourList">
                  Read the <a href="https://github.com/venkatesh2615/panelcoach-skills-sarvam/blob/main/docs/RESULTS.md">measured results and limitations</a>
                  {" "}or explore the <a href="https://github.com/venkatesh2615/panelcoach-skills-sarvam/blob/main/docs/SARVAM_ECOSYSTEM.md">Sarvam integrations</a>.
                </p>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
