import { Download } from "lucide-react";

type CardProps = {
  skill: string;
  before: number;
  after: number;
  criteria: [boolean, boolean, boolean];
  languages: string;
  nextChallenge: string;
};

export function downloadProgressCard(p: CardProps) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 640;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const grad = ctx.createLinearGradient(0, 0, 1080, 640);
  grad.addColorStop(0, "#0b1520");
  grad.addColorStop(1, "#103538");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1080, 640);

  ctx.fillStyle = "#14b8a6";
  ctx.fillRect(0, 0, 1080, 8);

  ctx.strokeStyle = "rgba(94, 234, 212, 0.35)";
  ctx.lineWidth = 2;
  ctx.strokeRect(44, 44, 992, 552);

  ctx.fillStyle = "#5eead4";
  ctx.font = "700 20px system-ui, Segoe UI, sans-serif";
  ctx.fillText("SARVAM PANELCOACH  ·  SKILL PROGRESS CARD", 86, 106);

  ctx.fillStyle = "#f8fafc";
  ctx.font = "700 44px system-ui, Segoe UI, sans-serif";
  ctx.fillText(p.skill.slice(0, 34), 86, 176);

  // Progress bar line
  ctx.fillStyle = "#5eead4";
  ctx.font = "700 66px system-ui, Segoe UI, sans-serif";
  ctx.fillText(`${p.before}%`, 86, 286);
  ctx.fillStyle = "#2dd4bf";
  ctx.fillRect(280, 260, 290, 10);
  ctx.beginPath();
  ctx.moveTo(570, 245);
  ctx.lineTo(600, 265);
  ctx.lineTo(570, 285);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#6ee7b7";
  ctx.fillText(`${p.after}%`, 630, 286);

  const labels = [
    "Defined a concrete action",
    "Explained the causal reasoning",
    "Demonstrated how to verify",
  ];
  ctx.font = "600 24px system-ui, Segoe UI, sans-serif";
  labels.forEach((lbl, i) => {
    const ok = p.criteria[i];
    ctx.fillStyle = ok ? "#6ee7b7" : "#94a3b8";
    ctx.fillText(`${ok ? "✓" : "○"}  ${lbl}`, 86, 360 + i * 44);
  });

  ctx.fillStyle = "#cbd5e1";
  ctx.font = "500 20px system-ui, Segoe UI, sans-serif";
  ctx.fillText(`Practised in: ${p.languages}`, 86, 515);
  ctx.fillText(`Next challenge: ${p.nextChallenge}`, 86, 548);

  ctx.fillStyle = "#64748b";
  ctx.font = "500 15px system-ui, Segoe UI, sans-serif";
  ctx.fillText(
    "Privacy-safe summary · No private transcript included · Self-practice evidence (non-accredited)",
    86,
    580,
  );

  const a = document.createElement("a");
  a.download = "panelcoach-skill-progress.png";
  a.href = canvas.toDataURL("image/png");
  a.click();
}

export function ProgressCardButton(props: CardProps) {
  return (
    <button type="button" onClick={() => downloadProgressCard(props)}>
      <Download size={15} /> Download Skill Card (PNG)
    </button>
  );
}
