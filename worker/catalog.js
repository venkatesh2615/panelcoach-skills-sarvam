export const voices = {
  "en-IN": [
    "simran_en_customer",
    "dev_en_conversational",
    "ishita_en_customer",
    "kalpit_en_edtech",
  ],
  "hi-IN": ["amit_hi_conversational", "kavya_hi_conversational"],
  "ta-IN": ["gokul_ta_narration", "vijay_ta_narration"],
};
export const sample = [
  [
    "Ananya Krishnan",
    "Staff Backend & AI Architect",
    "System design, Python, Distributed databases",
    14,
  ],
  [
    "Vikram Rao",
    "Principal Platform Engineer",
    "Cloud architecture, Kubernetes, CI/CD",
    12,
  ],
  [
    "Meera Nair",
    "Engineering Director",
    "Leadership, Team scale, Mentoring",
    16,
  ],
  [
    "Arjun Mehta",
    "Senior Frontend Architect",
    "React, TypeScript, Web performance",
    9,
  ],
].map(([name, role, skills, years], i) => ({
  id: "p" + i,
  name,
  role,
  skills,
  years,
  gender: i % 2 ? "Male" : "Female",
  level: [3, 2, 1, 4][i],
  lang: "en-IN",
  voice: voices["en-IN"][i],
  quota: 5,
}));
export const rubric = [
  ["System design", 35],
  ["Technical depth", 30],
  ["Problem solving", 20],
  ["Communication clarity", 15],
];
export const anchors = [
  "No relevant explanation or unsupported claim",
  "Identifies part of the problem but misses a key constraint",
  "Explains a workable solution with a specific example",
  "Justifies trade-offs and accounts for failure cases",
  "Compares alternatives and validates a choice with evidence",
];
