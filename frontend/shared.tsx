import { AudioLines } from "lucide-react";
import { useEffect, useRef } from "react";
export const base = import.meta.env.VITE_API_BASE_URL || location.origin;
export const path = location.pathname;
export const go = (s: string) => location.assign(s);
export async function api(
  route: string,
  body?: any,
  token = sessionStorage.admin,
) {
  const form = body instanceof FormData;
  const res = await fetch(base + "/api/" + route, {
    method: body ? "POST" : "GET",
    headers: {
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(!form && body ? { "Content-Type": "application/json" } : {}),
    },
    body: form ? body : JSON.stringify(body),
  });
  if (!res.ok) {
    if (
      route.startsWith("admin/") &&
      res.status === 403 &&
      sessionStorage.admin
    ) {
      sessionStorage.removeItem("admin");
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
export function Face({ p, size = 48 }: { p: any; size?: number }) {
  const pos = {
    p0: [120, 108],
    p1: [281, 108],
    p2: [120, 233],
    p3: [281, 233],
  }[p.id] as number[];
  return (
    <div
      className={"face " + (pos ? "photo" : "")}
      style={{
        width: size,
        height: size,
        ...(pos
          ? {
              backgroundSize: size * 17.5 + "px auto",
              backgroundPosition:
                ((16 - pos[0]) * size) / 32 +
                "px " +
                ((16 - pos[1]) * size) / 32 +
                "px",
            }
          : {}),
      }}
    >
      {!pos && p.name?.slice(0, 2)}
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
export const people = [
  { id: "p0", name: "Ananya Krishnan", role: "Staff Backend Architect" },
  { id: "p1", name: "Vikram Rao", role: "Principal Platform Engineer" },
  { id: "p2", name: "Meera Nair", role: "Engineering Director" },
];
