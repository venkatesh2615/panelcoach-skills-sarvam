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
// Bulbul accepts these catalog speakers across its supported target languages.
for (const code of ["te-IN","kn-IN","ml-IN","mr-IN","bn-IN","gu-IN","pa-IN","od-IN"]) {
  voices[code] = ["dev_en_conversational","simran_en_customer"];
}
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
for (const [id,name,role,skills,lang] of [
  ["regional-ta","Kavitha Raman","Technical Architect · Chennai","System design, service reliability","ta-IN"],
  ["regional-hi","Amit Sinha","Engineering Lead · NCR","Team delivery, mentoring, trade-offs","hi-IN"],
  ["regional-te","Srinivas Rao","Cloud and Data Specialist · Hyderabad","Data pipelines, cloud operations","te-IN"]
]) sample.push({id,name,role,skills,lang,voice:voices[lang][0],years:12,gender:"",level:3,quota:5});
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
