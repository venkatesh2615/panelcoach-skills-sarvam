import { parse, sarvam } from "./sarvam.js";
const key = process.env.SARVAM_API_KEY;
const phrase = "Welcome to Panel Coach. Tell me about your work.";
const stream =
  "BT /F1 16 Tf 50 710 Td (Cloud engineer with Python skills) Tj ET";
let pdf = "%PDF-1.4\n",
  xref = "xref\n0 6\n0000000000 65535 f \n";
[
  "/Type /Catalog /Pages 2 0 R",
  "/Type /Pages /Kids [3 0 R] /Count 1",
  "/Type /Page /Parent 2 0 R /MediaBox [0 0 600 800] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R",
  "/Type /Font /Subtype /Type1 /BaseFont /Helvetica",
  "/Length " + stream.length + " >>\nstream\n" + stream + "\nendstream",
].forEach((v, i) => {
  xref += String(pdf.length).padStart(10, "0") + " 00000 n \n";
  pdf += i + 1 + " 0 obj\n<< " + v + (i === 4 ? "" : " >>") + "\nendobj\n";
});
pdf +=
  xref +
  "trailer\n<< /Root 1 0 R /Size 6 >>\nstartxref\n" +
  pdf.length +
  "\n%%EOF";
console.log(
  "Document AI",
  await parse(key, new File([pdf], "resume.pdf", { type: "application/pdf" })),
);
const { audios } = await sarvam(key, "text-to-speech", {
  model: "bulbul:v4-flash",
  speaker: "simran_en_customer",
  target_language_code: "en-IN",
  text: phrase,
});
const f = new FormData();
f.append(
  "file",
  new Blob([Buffer.from(audios[0], "base64")], { type: "audio/wav" }),
  "voice.wav",
);
f.append("model", "saaras:v4");
const { transcript } = await sarvam(key, "speech-to-text", f);
console.log("Bulbul → Saaras", transcript);
const result = await sarvam(key, "v1/chat/completions", {
  model: "sarvam-105b",
  messages: [{ role: "user", content: transcript + " Reply in ten words." }],
});
console.log("LLM", result.choices[0].message.content);
