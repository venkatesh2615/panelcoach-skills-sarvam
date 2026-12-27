export type SourceKind = "interview" | "document" | "video";

export type SourceChunk = {
  ref: string;
  text: string;
  heading?: string;
  startSec?: number;
};

export type SourcePacket = {
  id: string;
  kind: SourceKind;
  title: string;
  lang: string;
  sha256?: string;
  storedId?: string;
  version?: string;
  meta: {
    pageCount?: number;
    videoId?: string;
    durationSec?: number;
    ingestMethod?: string;
    docName?: string;
    truncated?: boolean;
  };
  chunks: SourceChunk[];
  createdAt: string;
  updatedAt: string;
};

const SOURCES_KEY = "pc.sources.v1";
const STUDY_KEY = "pc.study.v1";
const MAX_GUEST_SOURCES = 12;
const REST_MS = 8 * 3600 * 1000;

export function readGuestSources(): SourcePacket[] {
  try {
    const raw = localStorage.getItem(SOURCES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveGuestSource(packet: SourcePacket): SourcePacket[] {
  const existing = readGuestSources().filter(
    (s) => s.id !== packet.id && (!packet.sha256 || s.sha256 !== packet.sha256),
  );
  const next = [packet, ...existing].slice(0, MAX_GUEST_SOURCES);
  try {
    localStorage.setItem(SOURCES_KEY, JSON.stringify(next));
  } catch {
    // Keep only the newest 4 items if browser storage quota is tight
    localStorage.setItem(SOURCES_KEY, JSON.stringify(next.slice(0, 4)));
  }
  return next;
}

export function getGuestSource(id: string): SourcePacket | null {
  return readGuestSources().find((s) => s.id === id) || null;
}

export function deleteGuestSource(id: string): SourcePacket[] {
  const next = readGuestSources().filter((s) => s.id !== id);
  localStorage.setItem(SOURCES_KEY, JSON.stringify(next));
  return next;
}

export function readGuestHistory(): any[] {
  try {
    const raw = localStorage.getItem(STUDY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function clearGuestSources() {
  localStorage.removeItem(SOURCES_KEY);
}

/** Spaced recall: items practised earlier that rested >= 8h across a calendar day and are not yet mastered (100%). */
export function dueForRecall(history: any[], now = Date.now()): any[] {
  const startOfDay = (t: number) => {
    const d = new Date(t);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  };
  const bySkill = new Map<string, any>();
  for (const h of history) {
    if (!h?.skill || !h?.date) continue;
    const prev = bySkill.get(h.skill);
    if (!prev || h.date > prev.date) bySkill.set(h.skill, h);
  }
  const due: any[] = [];
  for (const h of bySkill.values()) {
    const at = Date.parse(h.date);
    if (!Number.isFinite(at)) continue;
    const lastScore = Array.isArray(h.scores) ? h.scores[h.scores.length - 1] : 0;
    const rested = now - at >= REST_MS && startOfDay(now) > startOfDay(at);
    if (rested && lastScore < 100) {
      due.push({ ...h, lastScore });
    }
  }
  return due.sort((a, b) => a.lastScore - b.lastScore).slice(0, 4);
}
