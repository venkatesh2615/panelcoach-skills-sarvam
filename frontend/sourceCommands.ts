// Multilingual voice & chat command detector (pure, deterministic).
export type CoachCommand =
  | "pause"
  | "repeat"
  | "example"
  | "diagram"
  | "source"
  | "quiz";

const PATTERNS: [CoachCommand, RegExp][] = [
  ["diagram", /\b(draw it|show diagram|diagram|whiteboard|चित्र|வரைபடம்|పటం)\b|diagram banao/i],
  ["source", /\b(show source|asli page|which page|proof|source quote|timestamp|where did that come from)\b|எந்த பக்கம்|पेज दिखाओ/i],
  ["pause", /\b(ruko|pause|hold on|stop|wait a sec|niruthu|aagu)\b|रुको|நிறுத்து|ఆగు/i],
  ["repeat", /\b(repeat|say again|phir se|dubara|slower|dheere|marubadiyum)\b|फिर से|धीरे|மீண்டும்/i],
  ["example", /\b(give me an example|example|udaharan|udaharanam)\b|उदाहरण|உதாரணம்|ఉదాహరణ/i],
  ["quiz", /\b(quiz me|test me|ask me a question|new question|viva)\b|सवाल पूछो|கேள்வி கேள்/i],
];

export function detectCoachCommand(input: string): CoachCommand | null {
  const s = (input || "").trim();
  if (!s || s.length > 90) return null;
  for (const [cmd, re] of PATTERNS) {
    if (re.test(s)) return cmd;
  }
  return null;
}

/** Measure average RMS amplitude from an audio Blob in the browser to skip silent clips before calling STT. */
export async function isSilentAudio(blob: Blob, threshold = 0.012): Promise<boolean> {
  if (!blob || blob.size < 400) return true;
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return false;
    const ctx = new AudioCtx();
    try {
      const buf = await blob.arrayBuffer();
      const decoded = await ctx.decodeAudioData(buf);
      const data = decoded.getChannelData(0);
      if (!data.length) return true;
      let sumSq = 0;
      const step = Math.max(1, Math.floor(data.length / 8000));
      let count = 0;
      for (let i = 0; i < data.length; i += step) {
        sumSq += data[i] * data[i];
        count++;
      }
      const rms = Math.sqrt(sumSq / Math.max(count, 1));
      return rms < threshold;
    } finally {
      void ctx.close();
    }
  } catch {
    return false;
  }
}
