import { useEffect, useMemo, useRef, useState as state } from "react";
import {
  Users,
  UsersRound,
  CalendarPlus,
  ClipboardList,
  GraduationCap,
  Play,
  Square,
  Plus,
  Send,
  ArrowUp,
  Trash2,
  Download,
  Copy,
  Check,
  Search,
  Sparkles,
  ImagePlus,
  X,
  ArrowLeft,
  CheckCircle2,
  Circle,
  ExternalLink,
  AlertCircle,
  Upload,
  FileText,
  Sliders,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import {
  api,
  Brand,
  Face,
  GoogleSignInButton,
  download,
  Wave,
  setWorkspace,
} from "./shared";
import { PanelAdmin, RoleDescription, CoachingLanguage } from "./practice";
import { AdminLearners } from "./learner";
import { Learning, Breakdown } from "./learning";
import { Observability } from "./observability";
import { Dashboard, historyRows, sessionType } from "./dashboard";
import { AvatarEditor } from "./AvatarEditor";
import { languageLabel } from "./languageLabels";
import { studyLanguages } from "../worker/languages.js";
import { validEmail } from "../worker/validation.js";
import "./admin.css";

const STRICTNESS = [
  {
    level: 1,
    name: "Supportive",
    desc: "Encouraging tone with gentle follow-ups for junior learners.",
    tone: "teal",
  },
  {
    level: 2,
    name: "Balanced",
    desc: "Constructive probing across fundamentals and trade-offs.",
    tone: "indigo",
  },
  {
    level: 3,
    name: "Deep dive",
    desc: "Presses on edge cases, failure modes, and metrics.",
    tone: "amber",
  },
  {
    level: 4,
    name: "Strict",
    desc: "Bar-raiser rigor expecting concrete evidence and numbers.",
    tone: "rose",
  },
] as const;

const safeId = () =>
  globalThis.crypto?.randomUUID?.() ??
  `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const BUILT_IN_IDS = new Set([
  "p0",
  "p1",
  "p2",
  "p3",
  "regional-ta",
  "regional-hi",
  "regional-te",
]);

function friendlyLang(code: string) {
  const full = (studyLanguages as Record<string, string>)[code];
  if (full) return `${languageLabel(full)} · ${code}`;
  if (code === "od-IN") return `${languageLabel("Odia")} · od-IN`;
  return code;
}

type Toast = { id: number; text: string; kind: "ok" | "err" | "info" };

export default function Admin() {
  const [route, setRoute] = state(location.pathname);
  const [data, set] = state<any>();
  const [session, identify] = state<any>();
  const [err, error] = state("");
  const [busy, wait] = state(false);
  const [counts, setCounts] = state<{
    panels?: number;
    reviews?: number;
    learners?: number;
  }>({});
  const [toasts, setToasts] = state<Toast[]>([]);
  const [confirmState, setConfirmState] = state<{
    title: string;
    body: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => void;
  } | null>(null);

  const signIn = useRef<HTMLDialogElement>(null);
  const pending = useRef<any>();
  const popup = useRef<Window | null>(null);
  const toastSeq = useRef(1);
  const [signingForSave, setSigningForSave] = state(false);

  const notify = (text: string, kind: "ok" | "err" | "info" = "ok") => {
    const id = toastSeq.current++;
    setToasts((prev) => [...prev.slice(-2), { id, text, kind }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  };

  const askConfirm = (
    title: string,
    body: string,
    confirmLabel: string,
    onConfirm: () => void,
    danger = false,
  ) => {
    setConfirmState({ title, body, confirmLabel, danger, onConfirm });
  };

  function navigate(to: string) {
    if (to === route) return;
    history.pushState(null, "", to);
    setRoute(to);
  }

  useEffect(() => {
    const onPop = () => setRoute(location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    const gate = (event: any) => {
      pending.current = event.detail;
      setSigningForSave(true);
      signIn.current?.showModal();
    };
    const onAuthMsg = (event: MessageEvent) => {
      if (event.origin !== location.origin) return;
      if (event.data?.type === "panelcoach:auth" && event.data?.ok) {
        resume().catch((e) => notify(e.message, "err"));
      }
    };
    window.addEventListener("admin-sign-in", gate);
    window.addEventListener("message", onAuthMsg);
    return () => {
      window.removeEventListener("admin-sign-in", gate);
      window.removeEventListener("message", onAuthMsg);
    };
  }, []);

  async function resume() {
    const s = await api("admin/session");
    if (!["owner", "reviewer"].includes(s.role)) {
      error(
        s.role === "closed"
          ? "Reviewer access is closed."
          : "Finish Google sign-in and try again.",
      );
      return;
    }
    setWorkspace(s.role + "." + s.id);
    identify(s);
    set((d: any) => ({ ...d, sandbox: s.role === "reviewer" }));
    popup.current?.close();
    pending.current?.resolve();
    pending.current = null;
    signIn.current?.close();
    notify(
      s.role === "reviewer"
        ? "Signed in to your isolated reviewer sandbox"
        : "Signed in to admin workspace",
    );
  }

  useEffect(() => {
    sessionStorage.removeItem("admin");
    api("learner/me")
      .then(async (me) => {
        if (!me) {
          setWorkspace("guest");
          identify({ role: "guest" });
          set({
            ...(await api("admin/personas")),
            sandbox: false,
            recording: false,
          });
          return;
        }
        const workspace = await api("admin/session");
        identify(workspace);
        if (workspace.role === "closed") return;
        setWorkspace(workspace.role + "." + workspace.id);
        const [profiles, h] = await Promise.all([
          api("admin/personas"),
          api("health"),
        ]);
        set({
          ...profiles,
          recording: workspace.role === "owner" && h.recording,
          sandbox: workspace.role === "reviewer",
        });
      })
      .catch((e) => error(e.message));

    Promise.allSettled([
      api("admin/panels"),
      api("admin/interviews"),
      api("admin/learners"),
    ]).then(([p, r, l]) => {
      setCounts({
        panels: p.status === "fulfilled" && Array.isArray(p.value) ? p.value.length : undefined,
        reviews: r.status === "fulfilled" && Array.isArray(r.value) ? r.value.length : undefined,
        learners: l.status === "fulfilled" && Array.isArray(l.value) ? l.value.length : undefined,
      });
    });

    function restore(e: PageTransitionEvent) {
      if (e.persisted) location.reload();
    }
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

  async function logout() {
    try {
      await api("learner/logout", { owner: session.id });
      sessionStorage.removeItem("pc.lesson");
      sessionStorage.removeItem("pc.link");
      location.replace("/admin");
    } catch (e: any) {
      notify(e.message, "err");
    }
  }

  function toggleAccess() {
    askConfirm(
      session.enabled ? "Close reviewer access?" : "Open reviewer access?",
      session.enabled
        ? "Signed-in Google users outside Super Admin will lose access to masked records and logs."
        : "Allow signed-in Google users to view masked records, costs, and test edits inside their own isolated sandbox.",
      session.enabled ? "Close access" : "Open access",
      async () => {
        wait(true);
        try {
          const next = await api("admin/access", { enabled: !session.enabled });
          identify({ ...session, ...next });
          notify(next.enabled ? "Reviewer access opened" : "Reviewer access closed");
        } catch (e: any) {
          notify(e.message, "err");
        } finally {
          wait(false);
        }
      },
      session.enabled,
    );
  }

  if (!session)
    return (
      <main style={{ padding: 40, fontFamily: "Inter, sans-serif" }}>
        {err || "Opening workspace…"}
      </main>
    );
  if (session.role === "closed")
    return (
      <main style={{ padding: 40, maxWidth: 520, margin: "10vh auto" }}>
        <Brand />
        <h1>Reviewer access is closed</h1>
        <p>Ask the workspace owner to reopen reviewer access.</p>
        <div className="row">
          <a className="button" href="/learner">
            My learning
          </a>
          <button onClick={logout}>Sign out</button>
        </div>
      </main>
    );

  const owner = session.role === "owner";
  const isPersonas = route.includes("/personas");
  const isPanels = route === "/admin/panels";
  const isNew = route.endsWith("/new");
  const isLearners = route === "/admin/learners";
  const isReviewDetail = /^\/admin\/interviews\/[^/]+\/review$/.test(route);
  const pageTitle = isPanels
    ? "Practice panels"
    : isPersonas
      ? "Persona library"
      : isNew
        ? "New interview"
        : isLearners
          ? "Learners"
          : isReviewDetail
            ? "Interview review"
            : "Reviews & audits";

  const navLinks = [
    ["/admin/personas", "Persona library", Users, data?.list?.length],
    ["/admin/panels", "Practice panels", UsersRound, counts.panels],
    ["/admin/interviews/new", "New interview", CalendarPlus, undefined],
    ["/admin/reviews", "Reviews & audits", ClipboardList, counts.reviews],
    ["/admin/learners", "Learners", GraduationCap, counts.learners],
  ] as const;

  return (
    <div className="admin">
      <aside className="admSide">
        <Brand />
        <nav className="admNavGroup" aria-label="Admin navigation">
          {navLinks.map(([to, label, Icon, count]) => {
            const active =
              route === to || (label.startsWith("Reviews") && isReviewDetail);
            return (
              <a
                key={to}
                href={to}
                className={"admNavItem " + (active ? "selected" : "")}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                  e.preventDefault();
                  navigate(to);
                }}
              >
                <span className="admNavLead">
                  <Icon />
                  {label}
                </span>
                {count != null && <span className="admNavCount">{count}</span>}
              </a>
            );
          })}
        </nav>
        <div className="admSideFoot">
          <a className="admSideLink" href="/learner">
            <ExternalLink size={14} /> Learner workspace
          </a>
          <a className="admSideLink" href="/practice">
            <Play size={14} /> Self practice
          </a>
        </div>
      </aside>

      <div className="workspace">
        <header className="admTopbar">
          <div className="admCrumb">
            <span>Admin workspace</span>
            <span>/</span>
            <strong>{pageTitle}</strong>
          </div>
          <div className="admTopActions">
            <span className={"admRolePill " + (owner ? "owner" : session.role === "guest" ? "guest" : "")}>
              <ShieldCheck size={12} />
              {owner ? "Super Admin" : session.role === "guest" ? "Guest preview" : "Reviewer"}
            </span>
            {owner && (
              <button
                className={"admAccessBtn " + (session.enabled ? "open" : "closed")}
                disabled={busy}
                onClick={toggleAccess}
              >
                {session.enabled ? "Reviewers: Open" : "Reviewers: Closed"}
              </button>
            )}
            {session.role === "guest" ? (
              <button
                className="admBtn primary"
                onClick={() => {
                  setSigningForSave(false);
                  signIn.current?.showModal();
                }}
              >
                Sign in
              </button>
            ) : (
              <button className="admTopSignOut" onClick={logout}>
                <LogOut size={13} /> Sign out
              </button>
            )}
          </div>
        </header>

        <div className="admCanvas">
          {!data ? (
            <div style={{ padding: 32 }}>{err || "Loading workspace…"}</div>
          ) : isPanels ? (
            <PanelAdmin notify={notify} onNavigate={navigate} />
          ) : isNew ? (
            <Builder
              data={data}
              notify={notify}
              onNavigate={navigate}
              onCreated={() =>
                setCounts((c) => ({ ...c, reviews: (c.reviews ?? 0) + 1 }))
              }
            />
          ) : isPersonas ? (
            <Library
              data={data}
              set={set}
              notify={notify}
              askConfirm={askConfirm}
            />
          ) : isLearners ? (
            <AdminLearners />
          ) : (
            <Reviews
              route={route}
              onNavigate={navigate}
              sandbox={false}
              notify={notify}
            />
          )}
        </div>
      </div>

      <dialog
        ref={signIn}
        style={{
          borderRadius: 16,
          border: "1px solid #e2e8f0",
          padding: 24,
          width: "min(400px, 92vw)",
          boxShadow: "0 20px 50px rgba(15, 23, 42, 0.18)",
        }}
        onClose={() => {
          setSigningForSave(false);
          pending.current?.reject(Error("Changes were not saved."));
          pending.current = null;
        }}
      >
        <h2 style={{ margin: "0 0 6px", fontSize: 19 }}>
          {signingForSave ? "Save your changes" : "Sign in to Admin workspace"}
        </h2>
        <p style={{ margin: "0 0 18px", color: "#475569", fontSize: 13.5, lineHeight: 1.5 }}>
          Sign in with Google to save, invite, or manage records in the shared workspace.
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <GoogleSignInButton
            full
            onClick={() => {
              if (!signingForSave) {
                location.assign("/api/auth/google?workspace=admin");
                return;
              }
              popup.current = window.open(
                "/api/auth/google?workspace=admin&popup=1",
                "panelcoach-login",
                "popup,width=500,height=620",
              );
            }}
          />
          {signingForSave && (
            <button
              type="button"
              style={{ fontSize: 12.5, color: "#475569" }}
              onClick={() => resume().catch((e) => notify(e.message, "err"))}
            >
              Already signed in? Continue
            </button>
          )}
          <button type="button" onClick={() => signIn.current?.close()}>
            Cancel
          </button>
        </div>
        {err && <p role="status" style={{ marginTop: 10, color: "#b91c1c", fontSize: 13 }}>{err}</p>}
      </dialog>

      {confirmState && (
        <div className="admModalBackdrop" role="dialog" aria-modal="true">
          <div className="admModal sm">
            <div className="admModalHead">
              <h3>{confirmState.title}</h3>
              <button
                className="admIconBtn"
                aria-label="Close dialog"
                onClick={() => setConfirmState(null)}
              >
                <X size={15} />
              </button>
            </div>
            <div className="admModalBody">
              <p style={{ margin: 0, fontSize: 13.5 }}>{confirmState.body}</p>
            </div>
            <div className="admModalFoot" style={{ justifyContent: "flex-end" }}>
              <button onClick={() => setConfirmState(null)}>Cancel</button>
              <button
                className={confirmState.danger ? "admDangerBtn" : "primary"}
                onClick={() => {
                  const fn = confirmState.onConfirm;
                  setConfirmState(null);
                  fn();
                }}
              >
                {confirmState.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="admToastWrap" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={"admToast " + t.kind}>
            {t.kind === "err" ? <AlertCircle size={15} /> : <CheckCircle2 size={15} />}
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ============================================================
   1. Persona Library (Zero-Scroll Split-Pane + Avatar Editor)
   ============================================================ */
function SkillChipsEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  const [draft, setDraft] = state("");
  const chips = value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  function addChip(raw: string) {
    const incoming = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!incoming.length) return;
    const merged = Array.from(new Set([...chips, ...incoming]));
    onChange(merged.join(", "));
    setDraft("");
  }

  return (
    <div className="admChipEditor">
      {chips.map((tag) => (
        <span key={tag} className="admSkillChip">
          {tag}
          <button
            type="button"
            aria-label={"Remove " + tag}
            onClick={() => onChange(chips.filter((c) => c !== tag).join(", "))}
          >
            <X size={11} />
          </button>
        </span>
      ))}
      <input
        className="admChipInput"
        placeholder={chips.length ? "Add skill…" : "Type a skill and press Enter"}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            addChip(draft);
          } else if (e.key === "Backspace" && !draft && chips.length) {
            onChange(chips.slice(0, -1).join(", "));
          }
        }}
        onBlur={() => {
          if (draft.trim()) addChip(draft);
        }}
      />
    </div>
  );
}

function Library({
  data,
  set,
  notify,
  askConfirm,
}: {
  data: any;
  set: any;
  notify: (msg: string, kind?: "ok" | "err" | "info") => void;
  askConfirm: any;
}) {
  const [q, search] = state("");
  const [filter, setFilter] = state<
    "all" | "english" | "regional" | "strict" | "custom"
  >("all");
  const [p, edit] = state<any>(null);
  const [isNew, setIsNew] = state(false);
  const [dirty, setDirty] = state(false);
  const [insTab, setInsTab] = state<"profile" | "voice" | "behavior">("profile");
  const [avatarOpen, setAvatarOpen] = state(false);
  const [playing, play] = state("");
  const [saving, setSaving] = state(false);
  const audio = useRef<HTMLAudioElement | null>(null);

  const update = (k: string, v: any) => {
    setDirty(true);
    edit((cur: any) => ({ ...cur, [k]: v }));
  };

  function openNew() {
    setIsNew(true);
    setDirty(false);
    setInsTab("profile");
    edit({
      id: safeId(),
      name: "",
      role: "",
      years: 6,
      skills: "",
      gender: "Female",
      lang: "en-IN",
      voice: data.voices["en-IN"][0],
      level: 2,
      quota: 5,
      avatar: "preset:grad-teal",
      text: "",
    });
  }

  function openEdit(item: any) {
    setIsNew(false);
    setDirty(false);
    setInsTab("profile");
    edit({ ...item });
  }

  function duplicatePersona(item: any) {
    setIsNew(true);
    setDirty(true);
    setInsTab("profile");
    edit({
      ...item,
      id: safeId(),
      name: item.name + " (Copy)",
      avatar:
        item.avatar ||
        (BUILT_IN_IDS.has(item.id) && item.id.startsWith("p")
          ? "preset:" + item.id
          : "preset:grad-indigo"),
    });
  }

  function stopAudio() {
    audio.current?.pause();
    audio.current = null;
    play("");
  }

  async function preview(profile: any) {
    if (playing === (profile.id || profile.name)) {
      stopAudio();
      return;
    }
    stopAudio();
    try {
      const key = profile.id || profile.name;
      play(key);
      const { audios } = await api("admin/voice-preview", profile);
      const a = (audio.current = new Audio("data:audio/wav;base64," + audios[0]));
      a.onended = () => play("");
      await a.play();
    } catch (e: any) {
      play("");
      notify(e.message, "err");
    }
  }

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return data.list.filter((x: any) => {
      if (filter === "english" && x.lang !== "en-IN") return false;
      if (filter === "regional" && x.lang === "en-IN") return false;
      if (filter === "strict" && x.level < 3) return false;
      if (filter === "custom" && BUILT_IN_IDS.has(x.id)) return false;
      if (!query) return true;
      return [x.name, x.role, x.skills, x.lang, x.voice]
        .join(" ")
        .toLowerCase()
        .includes(query);
    });
  }, [data.list, q, filter]);

  async function savePersona(e: React.FormEvent) {
    e.preventDefault();
    if (!p?.name?.trim() || !p?.role?.trim()) {
      notify("Enter both a name and role title.", "err");
      setInsTab("profile");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        ...p,
        name: p.name.trim(),
        role: p.role.trim(),
        years: Number(p.years) || 1,
        skills: (p.skills || "")
          .split(",")
          .map((s: string) => s.trim())
          .filter(Boolean)
          .join(", "),
      };
      const res = await api("admin/personas", payload);
      set({ ...data, ...res });
      setDirty(false);
      setIsNew(false);
      notify(`Saved persona “${payload.name}”`);
    } catch (e: any) {
      notify(e.message, "err");
    } finally {
      setSaving(false);
    }
  }

  function deletePersona(item: any) {
    askConfirm(
      `Delete “${item.name}”?`,
      "This removes the custom persona from the library. Past interviews keep their saved snapshot.",
      "Delete persona",
      async () => {
        try {
          const res = await api("admin/personas/delete", { id: item.id });
          set({ ...data, ...res });
          edit(null);
          notify(`Deleted “${item.name}”`);
        } catch (e: any) {
          notify(e.message, "err");
        }
      },
      true,
    );
  }

  return (
    <div className={"library " + (p ? "hasInspector" : "")}>
      <div className="admLibPane">
        <div className="admPaneHeader">
          <div className="admTitleRow">
            <div>
              <h1>AI interviewer persona library</h1>
              <p>
                {data.list.length} personas · Upload & crop avatars, assign regional Bulbul v4 Flash voices, and tune strictness.
              </p>
            </div>
            <button className="primary admBtn" onClick={openNew}>
              <Plus size={15} /> Create persona
            </button>
          </div>
          <div className="admFilterStrip">
            <div className="admSearchBox">
              <Search />
              <input
                type="search"
                placeholder="Search personas…"
                value={q}
                onChange={(e) => search(e.target.value)}
              />
            </div>
            {(
              [
                ["all", `All (${data.list.length})`],
                ["english", "English"],
                ["regional", "Regional"],
                ["strict", "Deep/Strict"],
                ["custom", "Custom"],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                className="admChipBtn"
                aria-pressed={filter === k}
                onClick={() => setFilter(k)}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <main className="admScrollBody">
          {!filtered.length ? (
            <div className="admEmpty">
              <Users size={28} />
              <h3>No personas match these filters</h3>
              <p>Try clearing your search or create a new custom interviewer.</p>
              <div className="row" style={{ justifyContent: "center" }}>
                <button
                  onClick={() => {
                    search("");
                    setFilter("all");
                  }}
                >
                  Clear filters
                </button>
                <button className="primary" onClick={openNew}>
                  <Plus size={14} /> Create persona
                </button>
              </div>
            </div>
          ) : (
            <div className="cards">
              {filtered.map((x: any) => {
                const st = STRICTNESS[x.level - 1] || STRICTNESS[1];
                const isSelected = p?.id === x.id;
                const isPlaying = playing === x.id;
                const tags = (x.skills || "")
                  .split(",")
                  .map((s: string) => s.trim())
                  .filter(Boolean);
                return (
                  <article
                    key={x.id}
                    className={"admPersonaCard " + (isSelected ? "selected" : "")}
                    onClick={() => openEdit(x)}
                  >
                    <div className="admPersonaTop">
                      <Face p={x} size={58} rounded />
                      <div className="admPersonaMeta">
                        <h3>
                          {x.name}
                          {!BUILT_IN_IDS.has(x.id) && (
                            <span className="admPill indigo">Custom</span>
                          )}
                        </h3>
                        <p>
                          {x.role} · {x.years} yrs
                        </p>
                        <div className="admMetaPills">
                          <span className={"admPill " + st.tone}>{st.name}</span>
                          <span className="admPill">{x.lang}</span>
                        </div>
                      </div>
                    </div>

                    {tags.length > 0 && (
                      <div className="tags">
                        {tags.slice(0, 4).map((s: string, i: number) => (
                          <span key={i}>{s}</span>
                        ))}
                        {tags.length > 4 && <span>+{tags.length - 4}</span>}
                      </div>
                    )}

                    <div
                      className="admPersonaFoot"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="admVoiceTag" title={x.voice}>
                        {x.voice}
                      </span>
                      <div className="admCardBtns">
                        {isPlaying && (
                          <div className="admCardWave">
                            <Wave active />
                          </div>
                        )}
                        <button
                          type="button"
                          title={isPlaying ? "Stop preview" : "Preview voice"}
                          onClick={() => preview(x)}
                        >
                          {isPlaying ? <Square size={12} /> : <Play size={12} />}
                          {isPlaying ? "Stop" : "Preview"}
                        </button>
                        <button
                          type="button"
                          title="Duplicate persona"
                          onClick={() => duplicatePersona(x)}
                        >
                          <Copy size={12} />
                        </button>
                        <button type="button" onClick={() => openEdit(x)}>
                          Edit
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </main>
      </div>

      {p && (
        <form className="drawer admInspector" onSubmit={savePersona}>
          <div className="admInspectorHead">
            <h2>
              {isNew ? "New persona" : "Edit persona"}
              {dirty && <span className="admDirtyDot" title="Unsaved changes" />}
            </h2>
            <button
              type="button"
              className="admIconBtn"
              aria-label="Close inspector"
              onClick={() => edit(null)}
            >
              <X size={15} />
            </button>
          </div>

          <div className="admInspectorTabs">
            <div className="admSegTabs">
              <button
                type="button"
                aria-pressed={insTab === "profile"}
                onClick={() => setInsTab("profile")}
              >
                Profile
              </button>
              <button
                type="button"
                aria-pressed={insTab === "voice"}
                onClick={() => setInsTab("voice")}
              >
                Skills & voice
              </button>
              <button
                type="button"
                aria-pressed={insTab === "behavior"}
                onClick={() => setInsTab("behavior")}
              >
                Tone & preview
              </button>
            </div>
          </div>

          <div className="admInspectorBody">
            {insTab === "profile" && (
              <>
                <div className="admAvatarRow">
                  <Face p={p} size={64} rounded />
                  <div className="admAvatarMeta">
                    <b>Persona photo</b>
                    <small>Upload & crop, pick studio portrait, or monogram.</small>
                    <div className="row" style={{ gap: 6 }}>
                      <button
                        type="button"
                        className="admBtn"
                        onClick={() => setAvatarOpen(true)}
                      >
                        <ImagePlus size={14} /> Change avatar
                      </button>
                      {p.avatar && (
                        <button
                          type="button"
                          className="admGhostBtn"
                          onClick={() => update("avatar", "")}
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <label>
                  Full name
                  <input
                    required
                    placeholder="e.g. Karthik Subramanian"
                    value={p.name}
                    onChange={(e) => update("name", e.target.value)}
                  />
                </label>

                <label>
                  Role / title
                  <input
                    required
                    placeholder="e.g. Staff SRE · Bengaluru"
                    value={p.role}
                    onChange={(e) => update("role", e.target.value)}
                  />
                </label>

                <div className="admGrid2">
                  <label>
                    Experience (years)
                    <input
                      required
                      type="number"
                      min={1}
                      max={45}
                      value={p.years}
                      onChange={(e) => update("years", e.target.value)}
                    />
                  </label>
                  <label>
                    Gender
                    <select
                      value={p.gender || ""}
                      onChange={(e) => update("gender", e.target.value)}
                    >
                      <option value="">Unspecified</option>
                      <option value="Female">Female</option>
                      <option value="Male">Male</option>
                      <option value="Non-binary">Non-binary</option>
                    </select>
                  </label>
                </div>
              </>
            )}

            {insTab === "voice" && (
              <>
                <label>
                  Expertise tags
                  <SkillChipsEditor
                    value={p.skills || ""}
                    onChange={(v) => update("skills", v)}
                  />
                </label>

                <label>
                  Spoken language
                  <select
                    value={p.lang}
                    onChange={(e) => {
                      const nextLang = e.target.value;
                      setDirty(true);
                      edit((cur: any) => ({
                        ...cur,
                        lang: nextLang,
                        voice: data.voices[nextLang][0],
                      }));
                    }}
                  >
                    {Object.keys(data.voices).map((k) => (
                      <option key={k} value={k}>
                        {friendlyLang(k)}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Bulbul v4 Flash speaker
                  <select
                    value={p.voice}
                    onChange={(e) => update("voice", e.target.value)}
                  >
                    {data.voices[p.lang].map((k: string) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Test phrase
                  <textarea
                    rows={2}
                    placeholder="Welcome. Tell me about a system outage you debugged."
                    value={p.text || ""}
                    onChange={(e) => update("text", e.target.value)}
                  />
                </label>

                <button
                  type="button"
                  className="admBtn"
                  onClick={() => preview(p)}
                >
                  {playing === p.id ? <Square size={14} /> : <Play size={14} />}
                  {playing === p.id ? "Stop voice preview" : "Test voice"}
                </button>
              </>
            )}

            {insTab === "behavior" && (
              <>
                <div>
                  <small style={{ fontWeight: 600, color: "#334155", marginBottom: 6 }}>
                    Interviewer strictness ({p.level}/4)
                  </small>
                  <div className="admStrictGrid">
                    {STRICTNESS.map((s) => (
                      <button
                        key={s.level}
                        type="button"
                        className={"admStrictCard " + (p.level === s.level ? "active" : "")}
                        onClick={() => update("level", s.level)}
                      >
                        <b>
                          {s.level}. {s.name}
                        </b>
                        <small>{s.desc}</small>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <small style={{ fontWeight: 600, color: "#334155", marginBottom: 6 }}>
                    Live interview card preview
                  </small>
                  <div className="admLiveCardPreview">
                    <Face p={p} size={68} />
                    <b>{p.name || "Interviewer name"}</b>
                    <small>{p.role || "Role / title"}</small>
                    <small style={{ color: "#5eead4" }}>
                      {p.lang} · {p.voice}
                    </small>
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="admInspectorFoot">
            {!isNew && !BUILT_IN_IDS.has(p.id) && !data.sandbox ? (
              <button
                type="button"
                className="admDangerBtn"
                onClick={() => deletePersona(p)}
              >
                <Trash2 size={14} /> Delete
              </button>
            ) : !isNew ? (
              <button
                type="button"
                className="admGhostBtn"
                onClick={() => duplicatePersona(p)}
              >
                <Copy size={13} /> Duplicate
              </button>
            ) : (
              <span className="admHint">Draft</span>
            )}
            <div className="row" style={{ gap: 6 }}>
              <button type="button" className="admBtn" onClick={() => edit(null)}>
                Cancel
              </button>
              <button type="submit" className="primary admBtn" disabled={saving}>
                {saving ? "Saving…" : isNew ? "Create persona" : "Save changes"}
              </button>
            </div>
          </div>
        </form>
      )}

      {avatarOpen && p && (
        <AvatarEditor
          value={p.avatar}
          name={p.name || "P"}
          existing={data.list}
          onApply={(av) => update("avatar", av)}
          onClose={() => setAvatarOpen(false)}
        />
      )}
    </div>
  );
}

/* ============================================================
   2. New Interview Builder (Zero-Scroll 2-Pane Studio)
   ============================================================ */
function defaultSlot(minutesAhead = 5) {
  const d = new Date(Date.now() + minutesAhead * 60000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function Builder({
  data,
  notify,
  onNavigate,
  onCreated,
}: {
  data: any;
  notify: (msg: string, kind?: "ok" | "err" | "info") => void;
  onNavigate: (to: string) => void;
  onCreated: () => void;
}) {
  const [custom, pick] = state(false);
  const [step, setStep] = state<"role" | "candidate" | "panel">("role");
  const [role, choose] = state("");
  const [roles, list] = state<any[]>([]);
  const [title, rename] = state("");
  const [name, identify] = state("");
  const [email, address] = state("");
  const [slot, schedule] = state(() => defaultSlot(5));
  const [delivery, deliver] = state(
    data.sandbox ? "Sample only" : "Email invitation",
  );
  const [copied, setCopied] = state(false);

  useEffect(() => {
    api("admin/panels")
      .then((r) => list(r.filter((x: any) => x.enabled)))
      .catch((e) => notify(e.message, "err"));
  }, []);

  const selected = roles.find((x) => x.id === role);
  const emailing = delivery === "Email invitation";
  const usageIds = useRef<Record<string, string>>({});
  const [panel, set] = state<any[]>(data.list.slice(0, 3));
  const [rubric, weights] = state<any[]>(data.rubric);
  const [anchors, scale] = state<string[]>(data.anchors);
  const [docs, save] = state({ jd: "", resume: "" });
  const [docPdfs, setDocPdfs] = state<{
    jd: { name: string; text: string } | null;
    resume: { name: string; text: string } | null;
  }>({ jd: null, resume: null });
  const [parsing, setParsing] = state<{ jd: boolean; resume: boolean }>({
    jd: false,
    resume: false,
  });
  const [result, done] = state<any>();
  const [busy, wait] = state(false);

  const mergedJd = [
    docs.jd.trim(),
    docPdfs.jd?.text?.trim()
      ? (docs.jd.trim() ? `Uploaded Document (${docPdfs.jd.name})\n` : "") + docPdfs.jd.text.trim()
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  const mergedResume = [
    docs.resume.trim(),
    docPdfs.resume?.text?.trim()
      ? (docs.resume.trim() ? `Uploaded Document (${docPdfs.resume.name})\n` : "") + docPdfs.resume.text.trim()
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const total = rubric.reduce((s, x) => s + Number(x[1] || 0), 0);
  const people = custom ? panel : selected?.panel || [];
  const roleOk = custom ? !!(title.trim() && mergedJd) : !!selected;
  const candOk =
    !!name.trim() &&
    (!emailing || validEmail(email.trim())) &&
    new Date(slot).getTime() >= Date.now() - 900000 &&
    !parsing.jd &&
    !parsing.resume &&
    (!custom || !!mergedResume);
  const rubricOk =
    !custom ||
    (total === 100 &&
      rubric.every(([k]) => k.trim()) &&
      anchors.every((a) => a.trim()));
  const valid = roleOk && candOk && rubricOk;

  function normalizeRubric() {
    const sum = rubric.reduce((s, x) => s + Math.max(0, Number(x[1]) || 0), 0);
    if (!sum) {
      const even = Math.floor(100 / rubric.length);
      weights(
        rubric.map(([k], i) => [k, i === 0 ? 100 - even * (rubric.length - 1) : even]),
      );
      return;
    }
    const scaled = rubric.map(([k, w]) => [
      k,
      Math.round((Math.max(0, Number(w) || 0) * 100) / sum),
    ]);
    const diff = 100 - scaled.reduce((s, x) => s + Number(x[1]), 0);
    scaled[0][1] = Math.max(0, Number(scaled[0][1]) + diff);
    weights(scaled);
    notify("Rubric weights balanced to 100%");
  }

  async function file(k: "jd" | "resume", f?: File) {
    if (!f) return;
    const b = new FormData();
    b.append("file", f);
    b.append("kind", k);
    setParsing((p) => ({ ...p, [k]: true }));
    try {
      const r = await api("admin/parse", b);
      usageIds.current[k] = r.usageId;
      setDocPdfs((p) => ({ ...p, [k]: { name: f.name, text: r.text || "" } }));
      notify("Parsed PDF with Sarvam Document AI");
    } catch (e: any) {
      setDocPdfs((p) => ({ ...p, [k]: null }));
      notify(e.message, "err");
    } finally {
      setParsing((p) => ({ ...p, [k]: false }));
    }
  }

  const upload = (k: "jd" | "resume", t: string) => (
    <div className="doc" style={{ marginTop: 10 }}>
      <div className="spread" style={{ margin: "0 0 6px" }}>
        <b style={{ fontSize: 12.5 }}>{t}</b>
        <small style={{ fontWeight: 400 }}>Text, optional PDF, or both</small>
      </div>
      <textarea
        aria-label={t}
        rows={3}
        value={docs[k]}
        onChange={(e) => save({ ...docs, [k]: e.target.value })}
        placeholder={
          k === "jd"
            ? "Write or paste role requirements, responsibilities and skills (optional if PDF uploaded)…"
            : "Paste experience, projects, strengths and learning goals (optional if PDF uploaded)…"
        }
      />
      {!data.sandbox && (
        <div
          className={"admDocDrop " + (docPdfs[k] ? "done" : "")}
          style={{ marginTop: 6, flexWrap: "wrap" }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
            <FileText size={18} />
            <div>
              <b style={{ display: "block", fontSize: 12.5 }}>
                {parsing[k]
                  ? "Parsing with Document AI…"
                  : docPdfs[k]
                    ? `✓ ${docPdfs[k]!.name} · ${docPdfs[k]!.text.length.toLocaleString()} chars`
                    : `Attach ${t} PDF (optional)`}
              </b>
              <small>Up to 8 MB · Combined with text above via Sarvam Document AI</small>
            </div>
          </div>
          <div className="row" style={{ gap: 6 }}>
            <label
              className="button admBtn"
              style={{ margin: 0, cursor: parsing[k] ? "not-allowed" : "pointer" }}
            >
              <Upload size={13} /> {docPdfs[k] ? "Replace PDF" : "Upload PDF"}
              <input
                type="file"
                hidden
                aria-label={t + " PDF"}
                disabled={parsing[k]}
                accept=".pdf"
                onChange={(e) => file(k, e.target.files?.[0])}
              />
            </label>
            {docPdfs[k] && (
              <button
                type="button"
                className="admGhostBtn"
                onClick={() => setDocPdfs((p) => ({ ...p, [k]: null }))}
              >
                Remove
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );

  if (result)
    return (
      <main className="builder">
        <div className="admBuilderDone">
          <div className="row" style={{ color: "#059669", marginBottom: 8 }}>
            <CheckCircle2 size={22} />
            <h1 style={{ margin: 0, fontSize: 22 }}>
              {result.sample
                ? "Sample interview created"
                : result.sent
                  ? "Invitation sent"
                  : "Invitation link ready"}
            </h1>
          </div>
          <p>
            <b>{name}</b> · {custom ? title : selected?.title} ·{" "}
            {new Date(slot).toLocaleString()}
          </p>
          {!result.sample && (
            <>
              <small style={{ marginBottom: 6 }}>
                {result.sent
                  ? `Delivered to ${email} via Resend.`
                  : result.emailing
                    ? "Email delivery failed. Share this private link directly."
                    : "Share this time-gated link with the candidate."}
              </small>
              <div className="row" style={{ gap: 8, marginBottom: 16 }}>
                <input
                  aria-label="Invitation link"
                  readOnly
                  value={result.link}
                  onClick={(e) => e.currentTarget.select()}
                  style={{ flex: 1, margin: 0 }}
                />
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(result.link);
                    setCopied(true);
                    notify("Invitation link copied");
                    setTimeout(() => setCopied(false), 2000);
                  }}
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            </>
          )}
          <div className="row">
            <button
              onClick={() => {
                done(null);
                identify("");
                address("");
                save({ jd: "", resume: "" });
                schedule(defaultSlot(5));
                setStep("role");
              }}
            >
              <Plus size={14} /> New invitation
            </button>
            <button
              className="primary"
              onClick={() => onNavigate("/admin/interviews/" + result.id + "/review")}
            >
              View interview
            </button>
          </div>
        </div>
      </main>
    );

  return (
    <main className="builder">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!valid || busy || result) return;
          wait(true);
          try {
            const profileVal =
              (e.currentTarget.elements.namedItem("profile") as HTMLTextAreaElement | null)
                ?.value || "";
            const langVal =
              (e.currentTarget.elements.namedItem("coachingLanguage") as HTMLSelectElement | null)
                ?.value || "en-IN";
            const recVal = (
              e.currentTarget.elements.namedItem("recording") as HTMLInputElement | null
            )?.checked;
            const created = await api("admin/interviews", {
              title: custom ? title : selected?.title,
              name: name.trim(),
              email: emailing ? email.trim() : "",
              profile: profileVal,
              coachingLanguage: langVal,
              jd: mergedJd,
              resume: mergedResume,
              roleId: custom ? undefined : role,
              usageIds: usageIds.current,
              scheduled: new Date(slot).getTime(),
              timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
              recording: !!recVal,
              panel,
              rubric,
              anchors,
            });
            onCreated();
            done({ ...created, emailing });
            notify(created.sent ? "Invitation sent" : "Invitation link created");
          } catch (e: any) {
            notify(e.message, "err");
          } finally {
            wait(false);
          }
        }}
      >
        <div className="admEditorBar">
          <div className="row" style={{ gap: 14 }}>
            <h1 style={{ fontSize: 19, margin: 0 }}>New interview</h1>
            <div className="admSegTabs">
              <button
                type="button"
                aria-pressed={!custom}
                onClick={() => {
                  pick(false);
                  if (step === "panel") setStep("role");
                }}
              >
                <Users size={13} /> Use existing role
              </button>
              <button
                type="button"
                aria-pressed={custom}
                onClick={() => pick(true)}
              >
                <Plus size={13} /> Create custom role
              </button>
            </div>
          </div>
          <div className="admSegTabs">
            <button
              type="button"
              aria-pressed={step === "role"}
              onClick={() => setStep("role")}
            >
              1. Role & docs
            </button>
            <button
              type="button"
              aria-pressed={step === "candidate"}
              onClick={() => setStep("candidate")}
            >
              2. Candidate & time
            </button>
            {custom && (
              <button
                type="button"
                aria-pressed={step === "panel"}
                onClick={() => setStep("panel")}
              >
                3. Panel & rubric
              </button>
            )}
          </div>
        </div>

        <fieldset disabled={busy}>
          <div className="admBuilderGrid">
            <div className="admBuilderMain">
              {step === "role" && (
                <section>
                  <h3 style={{ margin: "0 0 10px" }}>
                    {custom ? "Custom role details" : "Choose a published practice panel"}
                  </h3>
                  {custom ? (
                    <>
                      <label>
                        Role title
                        <input
                          required
                          name="title"
                          placeholder="e.g. Senior Cloud Architect"
                          value={title}
                          onChange={(e) => rename(e.target.value)}
                        />
                      </label>
                      {upload("jd", "Job description")}
                    </>
                  ) : (
                    <>
                      <label>
                        Practice panel ({roles.length} published)
                        <select
                          value={role}
                          onChange={(e) => choose(e.target.value)}
                        >
                          <option value="">Choose a role…</option>
                          {roles.map((x) => (
                            <option key={x.id} value={x.id}>
                              {x.title}
                            </option>
                          ))}
                        </select>
                      </label>
                      {selected && (
                        <div style={{ marginTop: 10 }}>
                          <RoleDescription key={selected.id} jd={selected.jd} />
                        </div>
                      )}
                    </>
                  )}
                  <div className="spread" style={{ margin: "12px 0 0" }}>
                    <small>Next: fill candidate contact & schedule window.</small>
                    <button
                      type="button"
                      className="primary admBtn"
                      onClick={() => setStep("candidate")}
                    >
                      Continue to candidate →
                    </button>
                  </div>
                </section>
              )}

              {step === "candidate" && (
                <section>
                  <h3 style={{ margin: "0 0 10px" }}>Candidate & invitation schedule</h3>
                  <div className="admGrid2">
                    <label>
                      Candidate name
                      <input
                        maxLength={100}
                        name="name"
                        placeholder="Priya Sharma"
                        value={name}
                        onChange={(e) => identify(e.target.value)}
                      />
                    </label>
                    <label>
                      Delivery method
                      <select
                        value={delivery}
                        onChange={(e) => deliver(e.target.value)}
                      >
                        {data.sandbox ? (
                          <option>Sample only</option>
                        ) : (
                          <>
                            <option>Email invitation</option>
                            <option>Link only</option>
                          </>
                        )}
                      </select>
                    </label>
                    {emailing && (
                      <label>
                        Email address
                        <input
                          type="email"
                          name="email"
                          placeholder="candidate@example.com"
                          value={email}
                          onChange={(e) => address(e.target.value)}
                        />
                        {email && !validEmail(email.trim()) && (
                          <small className="admErr">Enter a valid email address.</small>
                        )}
                      </label>
                    )}
                    <label>
                      Interview time
                      <input
                        type="datetime-local"
                        name="scheduled"
                        value={slot}
                        onChange={(e) => schedule(e.target.value)}
                      />
                    </label>
                    <CoachingLanguage />
                  </div>
                  <div className="row" style={{ gap: 6, marginTop: 8 }}>
                    <small style={{ marginRight: 4 }}>Quick time:</small>
                    {[
                      ["Now (+2m)", () => defaultSlot(2)],
                      ["+1 hour", () => defaultSlot(60)],
                      [
                        "Tomorrow 10 AM",
                        () => {
                          const d = new Date(Date.now() + 86400000);
                          d.setHours(10, 0, 0, 0);
                          const pad = (n: number) => String(n).padStart(2, "0");
                          return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T10:00`;
                        },
                      ],
                    ].map(([lbl, fn]: any) => (
                      <button
                        key={lbl}
                        type="button"
                        className="admChipBtn"
                        onClick={() => schedule(fn())}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                  <small style={{ marginTop: 6 }}>
                    {Intl.DateTimeFormat().resolvedOptions().timeZone} · Join window opens 10m before to 15m after start.
                  </small>
                  <label style={{ marginTop: 12 }}>
                    Profile notes (optional)
                    <textarea
                      name="profile"
                      rows={2}
                      placeholder="Experience highlights and target goals"
                    />
                  </label>
                  {upload("resume", custom ? "Resume or background (required)" : "Resume or background (optional)")}
                  {custom && (
                    <div className="spread" style={{ margin: "12px 0 0" }}>
                      <button type="button" onClick={() => setStep("role")}>
                        ← Back
                      </button>
                      <button
                        type="button"
                        className="primary admBtn"
                        onClick={() => setStep("panel")}
                      >
                        Configure panel & rubric →
                      </button>
                    </div>
                  )}
                </section>
              )}

              {step === "panel" && custom && (
                <>
                  <section>
                    <div className="spread" style={{ margin: "0 0 10px" }}>
                      <h3 style={{ margin: 0 }}>Panel order & question quotas</h3>
                      {panel.length < 3 && (
                        <button
                          type="button"
                          className="admBtn"
                          onClick={() => {
                            const next = data.list.find(
                              (x: any) => !panel.some((y) => y.id === x.id),
                            );
                            if (next) set([...panel, next]);
                          }}
                        >
                          <Plus size={14} /> Add panelist
                        </button>
                      )}
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {panel.map((p, i) => (
                        <div
                          key={p.id}
                          style={{
                            display: "grid",
                            gridTemplateColumns: "auto minmax(0,1fr) 120px auto",
                            gap: 10,
                            alignItems: "center",
                            padding: 10,
                            borderRadius: 10,
                            border: "1px solid #e2e8f0",
                            background: "#f8fafc",
                          }}
                        >
                          <Face p={p} size={38} rounded />
                          <div>
                            <select
                              aria-label={"Panelist " + (i + 1)}
                              style={{ margin: 0, height: 34 }}
                              value={p.id}
                              onChange={(e) =>
                                set(
                                  panel.map((x) =>
                                    x === p
                                      ? data.list.find((y: any) => y.id === e.target.value)
                                      : x,
                                  ),
                                )
                              }
                            >
                              {data.list.map((x: any) => (
                                <option
                                  key={x.id}
                                  disabled={panel.some((y) => y.id === x.id && y !== p)}
                                  value={x.id}
                                >
                                  {x.name} ({x.lang})
                                </option>
                              ))}
                            </select>
                            <small>{p.role}</small>
                          </div>
                          <select
                            aria-label={"Quota " + (i + 1)}
                            style={{ margin: 0, height: 34 }}
                            value={p.quota}
                            onChange={(e) =>
                              set(
                                panel.map((x) =>
                                  x === p ? { ...p, quota: +e.target.value } : x,
                                ),
                              )
                            }
                          >
                            {[5, 6, 7, 8].map((n) => (
                              <option key={n} value={n}>
                                {n} questions
                              </option>
                            ))}
                          </select>
                          <div className="row" style={{ gap: 4 }}>
                            {i > 0 && (
                              <button
                                type="button"
                                className="admIconBtn"
                                title="Move earlier"
                                onClick={() => {
                                  const a = [...panel];
                                  a.splice(i, 1);
                                  a.splice(i - 1, 0, p);
                                  set(a);
                                }}
                              >
                                <ArrowUp size={13} />
                              </button>
                            )}
                            {panel.length > 1 && (
                              <button
                                type="button"
                                className="admIconBtn"
                                title="Remove"
                                onClick={() => set(panel.filter((x) => x !== p))}
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section>
                    <div className="spread" style={{ margin: "0 0 4px" }}>
                      <h3 style={{ margin: 0 }}>
                        Scoring rubric ·{" "}
                        <span style={{ color: total === 100 ? "#059669" : "#dc2626" }}>
                          {total}% / 100%
                        </span>
                      </h3>
                      <button
                        type="button"
                        className="admChipBtn"
                        onClick={normalizeRubric}
                      >
                        <Sliders size={12} /> Auto-balance to 100%
                      </button>
                    </div>
                    <div className={"admWeightBar " + (total === 100 ? "" : "invalid")}>
                      <i style={{ width: Math.min(100, total) + "%" }} />
                    </div>
                    {rubric.map(([s, v], i) => (
                      <div
                        key={i}
                        style={{
                          display: "grid",
                          gridTemplateColumns: "minmax(0,1.4fr) 1fr 66px",
                          gap: 10,
                          alignItems: "center",
                          marginBottom: 8,
                        }}
                      >
                        <input
                          aria-label={"Criterion " + (i + 1)}
                          style={{ margin: 0, height: 34 }}
                          value={s}
                          onChange={(e) =>
                            weights(
                              rubric.map((x, j) =>
                                i === j ? [e.target.value, v] : x,
                              ),
                            )
                          }
                        />
                        <input
                          type="range"
                          aria-label={s + " weight"}
                          min={0}
                          max={100}
                          value={v}
                          onChange={(e) =>
                            weights(
                              rubric.map((x, j) =>
                                i === j ? [s, +e.target.value] : x,
                              ),
                            )
                          }
                        />
                        <input
                          type="number"
                          aria-label={s + " percent"}
                          min={0}
                          max={100}
                          style={{ margin: 0, height: 34 }}
                          value={v}
                          onChange={(e) =>
                            weights(
                              rubric.map((x, j) =>
                                i === j ? [s, Math.max(0, +e.target.value)] : x,
                              ),
                            )
                          }
                        />
                      </div>
                    ))}
                  </section>

                  <section>
                    <details>
                      <summary style={{ margin: 0 }}>Question scoring anchors (1–5)</summary>
                      <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
                        {anchors.map((s, i) => (
                          <div key={i} className="row" style={{ gap: 8, flexWrap: "nowrap" }}>
                            <span className="admPill">{i + 1}</span>
                            <input
                              style={{ margin: 0, height: 34 }}
                              value={s}
                              onChange={(e) =>
                                scale(
                                  anchors.map((x, j) =>
                                    i === j ? e.target.value : x,
                                  ),
                                )
                              }
                            />
                          </div>
                        ))}
                      </div>
                    </details>
                  </section>
                </>
              )}
            </div>

            <aside className="admBuilderSide">
              <div>
                <small style={{ fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase" }}>
                  Live invitation summary
                </small>
                <h2 style={{ margin: "4px 0 2px" }}>
                  {custom ? title || "Custom role" : selected?.title || "Select a role"}
                </h2>
                <small>
                  {people.length
                    ? `${people.length} panelists · ${people.reduce((n: number, p: any) => n + p.quota, 0)} questions`
                    : "Choose a practice panel or build a custom role"}
                </small>
              </div>

              <div className="admCheckList">
                <div className={"admCheckItem " + (roleOk ? "done" : "")}>
                  {roleOk ? <CheckCircle2 size={14} /> : <Circle size={14} />}
                  Role & job description ready
                </div>
                <div className={"admCheckItem " + (candOk ? "done" : "")}>
                  {candOk ? <CheckCircle2 size={14} /> : <Circle size={14} />}
                  Candidate, schedule & background
                </div>
                <div className={"admCheckItem " + (rubricOk ? "done" : "")}>
                  {rubricOk ? <CheckCircle2 size={14} /> : <Circle size={14} />}
                  Rubric weights total 100%
                </div>
              </div>

              {people.length > 0 && (
                <div className="admSummaryPanelists">
                  <small style={{ fontWeight: 600 }}>Panelists</small>
                  {people.map((p: any) => (
                    <div className="admSummaryPerson" key={p.id}>
                      <Face p={p} size={32} rounded />
                      <div style={{ minWidth: 0 }}>
                        <b style={{ display: "block", fontSize: 12.5 }}>{p.name}</b>
                        <small>{p.role}</small>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {(custom || selected) && (
                <div>
                  <small style={{ fontWeight: 600, marginBottom: 4 }}>
                    Rubric · {custom ? total : 100}%
                  </small>
                  {(custom ? rubric : selected.rubric).map(([k, w]: any, i: number) => (
                    <div className="pair" key={i}>
                      <span style={{ fontSize: 12 }}>{k}</span>
                      <b style={{ fontSize: 12 }}>{w}%</b>
                    </div>
                  ))}
                </div>
              )}

              <div className="admBuilderStickyFoot">
                <label className="admSwitch">
                  <input
                    type="checkbox"
                    name="recording"
                    disabled={!data.recording}
                  />
                  {data.recording
                    ? "Record session for 5 days"
                    : "Recording disabled (R2 not bound)"}
                </label>

                <button
                  type="submit"
                  className="primary full"
                  style={{ margin: 0 }}
                  disabled={busy || !valid}
                >
                  <Send size={15} />
                  {busy
                    ? "Creating…"
                    : emailing
                      ? "Send invitation"
                      : data.sandbox
                        ? "Create sample interview"
                        : "Create link"}
                </button>
              </div>
            </aside>
          </div>
        </fieldset>
      </form>
    </main>
  );
}

/* ============================================================
   3. Reviews & Audits (Zero-Scroll Dashboard + Tabbed Detail)
   ============================================================ */
function Reviews({
  route,
  onNavigate,
  sandbox,
  notify,
}: {
  route: string;
  onNavigate: (to: string) => void;
  sandbox: boolean;
  notify: (msg: string, kind?: "ok" | "err" | "info") => void;
}) {
  const isDetail = route.endsWith("review");
  const [samples, list] = state<any[]>([]);
  const [tab, select] = state("");
  const [error, fail] = state("");
  const [data, set] = state<any>();
  const video = useRef<HTMLVideoElement>(null);
  const [loading, wait] = state(false);

  useEffect(() => {
    if (sandbox && !isDetail) api("admin/samples").then(list).catch(() => {});
  }, [sandbox, isDetail]);

  useEffect(() => {
    set(undefined);
    fail("");
    select("");
    (isDetail ? api(route.slice(1)) : historyRows())
      .then(set)
      .catch((e) => fail(e.message));
  }, [route, isDetail]);

  if (error)
    return (
      <main style={{ padding: 32 }} role="alert">
        <p>{error}</p>
        <button onClick={() => location.reload()}>Try again</button>
      </main>
    );
  if (!data)
    return <main style={{ padding: 32 }}>Loading reviews…</main>;

  if (Array.isArray(data))
    return (
      <>
        {samples.length > 1 && (
          <details style={{ padding: "8px 20px", background: "#fff", borderBottom: "1px solid #e2e8f0" }}>
            <summary>My sample interviews ({samples.length - 1})</summary>
            {samples.slice(1).map((s) => (
              <a
                key={s.id}
                href={"/admin/interviews/" + s.id + "/review"}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate("/admin/interviews/" + s.id + "/review");
                }}
              >
                {s.name} · {s.title}
              </a>
            ))}
          </details>
        )}
        <Dashboard data={data} onNavigate={onNavigate} />
      </>
    );

  const r = data.report;
  const current = tab || (r ? "Scorecard" : "Profile & audit");
  const tabs = [
    ...(r
      ? ["Scorecard", "Conversation", ...(r.drills ? ["Learning plan"] : [])]
      : []),
    "Profile & audit",
    "Usage & logs",
  ];

  async function loadVideo() {
    wait(true);
    try {
      const parts = [];
      for (const u of data.video) {
        const res = await fetch(u);
        if (!res.ok) throw Error("Recording expired");
        parts.push(await res.blob());
      }
      if (video.current) {
        video.current.src = URL.createObjectURL(
          new Blob(parts, { type: "video/webm" }),
        );
        await video.current.play();
      }
    } catch (e: any) {
      notify(e.message, "err");
    } finally {
      wait(false);
    }
  }

  return (
    <main className="reviewDetail">
      <div className="admDetailHead">
        <div className="spread" style={{ margin: 0 }}>
          <div className="row" style={{ gap: 10 }}>
            <button
              className="admIconBtn"
              aria-label="Back to reviews"
              onClick={() => onNavigate("/admin/reviews")}
            >
              <ArrowLeft size={15} />
            </button>
            <div>
              <h1>
                {data.config.name} · {data.config.title}
              </h1>
              <div className="row" style={{ gap: 8, fontSize: 12 }}>
                <span className="admPill teal">{sessionType(data.config)}</span>
                <span className="admPill">
                  {r
                    ? `${r.verdict}${r.score == null ? "" : ` · ${r.score}/100`}`
                    : data.status}
                </span>
                <span style={{ color: "#64748b" }}>{data.config.email}</span>
                {data.config.inputMethod && (
                  <span style={{ color: "#64748b" }}>
                    · Input: {data.config.inputMethod}
                  </span>
                )}
              </div>
            </div>
          </div>
          {r && data.pdf && (
            <button className="primary admBtn" onClick={() => download(data.pdf)}>
              <Download size={14} /> Official PDF report
            </button>
          )}
        </div>
        {data.redacted && (
          <small style={{ color: "#92400e" }}>
            Live record · private text, downloads and recordings are restricted. Open Usage & logs for costs and latency.
          </small>
        )}
        <nav className="admSegTabs" aria-label="Review sections">
          {tabs.map((k) => (
            <button
              key={k}
              aria-pressed={current === k}
              onClick={() => select(k)}
            >
              {k}
            </button>
          ))}
        </nav>
      </div>

      <div className="admScrollBody">
        {current === "Usage & logs" && (
          <Observability
            data={data}
            refresh={() => api(route.slice(1)).then(set).catch((e) => notify(e.message, "err"))}
          />
        )}

        {current === "Profile & audit" && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(360px, 100%), 1fr))", gap: 14 }}>
            <section>
              <h4>Interview configuration</h4>
              <p>
                {new Date(data.config.scheduled).toLocaleString()} · {data.status}
              </p>
              <div className="admSummaryPanelists">
                {data.config.panel.map((p: any) => (
                  <div className="admSummaryPerson" key={p.id}>
                    <Face p={p} size={36} rounded />
                    <div>
                      <b style={{ display: "block", fontSize: 13 }}>{p.name}</b>
                      <small>
                        {p.role} · {p.quota} questions · {p.voice}
                      </small>
                    </div>
                  </div>
                ))}
              </div>
              <div className="tags" style={{ marginTop: 12 }}>
                {data.config.rubric.map(([k, w]: any) => (
                  <span key={k}>
                    {k} · {w}%
                  </span>
                ))}
              </div>
            </section>

            <section>
              <h4>5-day screen & webcam audit</h4>
              {data.video.length ? (
                <>
                  <video controls ref={video} />
                  <button disabled={loading} onClick={loadVideo}>
                    {loading ? "Loading…" : "Load recording"}
                  </button>
                </>
              ) : (
                <p>
                  {data.config.recording
                    ? "Recording unavailable or expired."
                    : "Recording disabled for this session."}
                </p>
              )}
              <div className="row" style={{ gap: 6, marginTop: 10 }}>
                {[
                  ...data.events,
                  ...(r?.turns || []).filter((x: any) => x.intervention),
                ].map((x: any, i: number) => (
                  <button
                    key={i}
                    className="admChipBtn"
                    onClick={() => {
                      if (video.current) video.current.currentTime = x.offset;
                    }}
                  >
                    {x.offset != null ? `${x.offset}s · ` : ""}{x.label || x.intervention}
                  </button>
                ))}
              </div>
            </section>

            <section style={{ gridColumn: "1 / -1" }}>
              <h4>Learner background</h4>
              <p>{data.config.profile || "No profile note provided."}</p>
              <details>
                <summary>Resume</summary>
                <p style={{ whiteSpace: "pre-line" }}>{data.config.resume}</p>
              </details>
              <details>
                <summary>Job requirements</summary>
                <p style={{ whiteSpace: "pre-line" }}>{data.config.jd}</p>
              </details>
            </section>
          </div>
        )}

        {current === "Learning plan" && <Learning r={r} />}

        {current === "Scorecard" && (
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.4fr) minmax(260px,0.9fr)", gap: 14 }}>
            <section>
              <Breakdown r={r} />
            </section>
            <section>
              <h4>Persona evaluations</h4>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {r.panel.map((p: any) => (
                  <div
                    key={p.name}
                    style={{
                      padding: 12,
                      borderRadius: 10,
                      background: "#f8fafc",
                      border: "1px solid #e2e8f0",
                    }}
                  >
                    <div className="spread" style={{ margin: "0 0 4px" }}>
                      <b>{p.name}</b>
                      <span className="admPill teal">{p.score}/5</span>
                    </div>
                    <p style={{ margin: 0, fontSize: 12.5 }}>{p.feedback}</p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {current === "Conversation" && (
          <section>
            <h4>
              Conversation · {r.turns.length}{" "}
              {r.turns.length === 1 ? "question" : "questions"}
            </h4>
            {!r.turns.length && <p>No answers were recorded.</p>}
            {r.turns.map((t: any, i: number) => (
              <details key={i} open={i === 0}>
                <summary>
                  {i + 1}. {t.name} ·{" "}
                  {t.score == null ? "Not scored" : t.score + "/5"}
                  {t.intervention && " · Intervention"}
                </summary>
                <b>{t.question}</b>
                {t.clarifications?.map((q: string, j: number) => (
                  <p key={j}>Clarification · {q}</p>
                ))}
                <p>{t.answer || "No response"}</p>
                <small>
                  {r.rubric?.[t.criterion]?.[0]} {t.feedback}
                </small>
              </details>
            ))}
          </section>
        )}
      </div>
    </main>
  );
}
