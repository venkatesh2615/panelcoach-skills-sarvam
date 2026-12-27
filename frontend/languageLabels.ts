const nativeNames: Record<string, string> = {
  "Bengali": "বাংলা",
  "Gujarati": "ગુજરાતી",
  "Hindi": "हिन्दी",
  "Kannada": "ಕನ್ನಡ",
  "Malayalam": "മലയാളം",
  "Marathi": "मराठी",
  "Odia": "ଓଡ଼ିଆ",
  "Punjabi": "ਪੰਜਾਬੀ",
  "Tamil": "தமிழ்",
  "Telugu": "తెలుగు",
  "Assamese": "অসমীয়া",
  "Bodo": "बर’",
  "Dogri": "डोगरी",
  "Kashmiri": "کٲشُر",
  "Konkani": "कोंकणी",
  "Maithili": "मैथिली",
  "Manipuri": "ꯃꯤꯇꯩꯂꯣꯟ",
  "Nepali": "नेपाली",
  "Sanskrit": "संस्कृतम्",
  "Santali": "ᱥᱟᱱᱛᱟᱲᱤ",
  "Sindhi": "سنڌي",
  "Urdu": "اردو"
};

export function languageLabel(english: string) {
  return nativeNames[english] ? `${english} (${nativeNames[english]})` : english;
}
