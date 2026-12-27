import { AudioLines } from "lucide-react";
import { useEffect, useRef } from "react";
export const base = import.meta.env.VITE_API_BASE_URL || location.origin;
export const path = location.pathname;
export const go = (s: string) => location.assign(s);
let workspace = "";
export function setWorkspace(value: string) {
  workspace = value;
}
export async function api(route: string, body?: any, token = "", method?: string) {
  if (workspace === "guest" && route.startsWith("admin/") && body && route !== "admin/voice-preview") {
    await new Promise<void>((resolve, reject) => window.dispatchEvent(new CustomEvent("admin-sign-in", {detail:{resolve,reject}})));
  }
  const form = body instanceof FormData;
  const verb = method || (body ? "POST" : "GET");
  const res = await fetch(base + "/api/" + route, {
    method: verb,
    headers: {
      ...(workspace && route.startsWith("admin/")
        ? { "X-Workspace": workspace }
        : {}),
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(!form && body && verb !== "DELETE" ? { "Content-Type": "application/json" } : {}),
    },
    body: verb === "GET" || verb === "DELETE" ? undefined : form ? body : JSON.stringify(body),
  });
  if (!res.ok) {
    if (
      workspace &&
      route.startsWith("admin/") &&
      res.status === 403 &&
      route !== "admin/session"
    ) {
      const status = await fetch(base + "/api/admin/session");
      if (!status.ok || (await status.json()).role === "closed")
        location.reload();
    }
    throw Error(await res.text());
  }
  return res.json();
}
export function Brand() {
  return (
    <a className="brand" href="/">
      <i>
        <AudioLines />
      </i>
      <span>
        SARVAM AI<small>PanelCoach</small>
      </span>
    </a>
  );
}
export const PORTRAIT_POS: Record<string, [number, number]> = {
  p0: [120, 108],
  p1: [281, 108],
  p2: [120, 233],
  p3: [281, 233],
};
export const AVATAR_GRADIENTS: Record<string, string> = {
  "grad-teal": "linear-gradient(135deg, #0d9488, #0f766e)",
  "grad-indigo": "linear-gradient(135deg, #4f46e5, #3730a3)",
  "grad-slate": "linear-gradient(135deg, #334155, #1e293b)",
  "grad-amber": "linear-gradient(135deg, #d97706, #b45309)",
  "grad-rose": "linear-gradient(135deg, #e11d48, #9f1239)",
  "grad-emerald": "linear-gradient(135deg, #059669, #065f46)",
};
export function initials(name?: string) {
  const parts = String(name || "?")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
export function Face({
  p,
  size = 48,
  rounded = false,
}: {
  p: any;
  size?: number;
  rounded?: boolean;
}) {
  const av = typeof p?.avatar === "string" ? p.avatar : "";
  const isData = av.startsWith("data:image/") || av.startsWith("/demo-avatars/");
  const presetKey = av.startsWith("preset:p")
    ? av.slice("preset:".length)
    : !av && PORTRAIT_POS[p?.id]
      ? p.id
      : "";
  const pos = presetKey ? PORTRAIT_POS[presetKey] : undefined;
  const gradKey = av.startsWith("preset:grad-")
    ? av.slice("preset:".length)
    : "";
  const grad = gradKey ? AVATAR_GRADIENTS[gradKey] : undefined;
  const style: React.CSSProperties = {
    width: size,
    height: size,
    fontSize: Math.max(12, Math.round(size * 0.34)),
    borderRadius: rounded ? Math.max(8, Math.round(size * 0.2)) : "50%",
    overflow: "hidden",
    ...(pos
      ? {
          backgroundSize: size * 17.5 + "px auto",
          backgroundPosition:
            ((16 - pos[0]) * size) / 32 +
            "px " +
            ((16 - pos[1]) * size) / 32 +
            "px",
        }
      : grad
        ? { background: grad }
        : {}),
  };
  return (
    <div className={"face " + (pos && !isData ? "photo" : "")} style={style}>
      {isData ? (
        <img
          src={av}
          alt={p?.name || "Persona avatar"}
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
        />
      ) : !pos ? (
        initials(p?.name)
      ) : null}
    </div>
  );
}
export function Preview({ stream }: { stream: MediaStream }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [stream]);
  return <video autoPlay playsInline muted ref={ref} />;
}
export function Wave({ active = true }) {
  return (
    <div className={"wave " + (active ? "moving" : "")}>
      {Array.from({ length: 61 }, (_, i) => (
        <i
          key={i}
          style={{
            height: 4 + Math.abs(Math.sin(i * 0.22) * Math.cos(i * 0.91)) * 49,
            animationDelay: -i * 0.134 + "s",
          }}
        />
      ))}
    </div>
  );
}
export function download(url: string) {
  fetch(url)
    .then((r) => {
      if (!r.ok) throw Error("PDF unavailable");
      return r.blob();
    })
    .then((b) => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = "PanelCoach.pdf";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    })
    .catch((e) => alert(e.message));
}
export const GoogleMark = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" style={{ flexShrink: 0 }}>
    <path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.615z"/>
    <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"/>
    <path fill="#FBBC05" d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z"/>
    <path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z"/>
  </svg>
);

export function GoogleSignInButton({
  href,
  onClick,
  label = "Continue with Google",
  full = false,
  className = "",
}: {
  href?: string;
  onClick?: () => void;
  label?: string;
  full?: boolean;
  className?: string;
}) {
  const cls = `googleBtn${full ? " full" : ""}${className ? " " + className : ""}`;
  if (href) {
    return (
      <a className={cls} href={href}>
        <GoogleMark />
        <span>{label}</span>
      </a>
    );
  }
  return (
    <button type="button" className={cls} onClick={onClick}>
      <GoogleMark />
      <span>{label}</span>
    </button>
  );
}

export const people = [
  { id: "p0", name: "Ananya Krishnan", role: "Staff Backend Architect" },
  { id: "p1", name: "Vikram Rao", role: "Principal Platform Engineer" },
  { id: "p2", name: "Meera Nair", role: "Engineering Director" },
];
