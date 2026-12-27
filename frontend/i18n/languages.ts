export interface UiLanguageMeta {
  code: string;
  english: string;
  native: string;
  short: string;
  htmlLang: string;
}

export const UI_DEFAULT_LANG = "en-IN";
export const UI_LANG_KEY = "pc.uiLang";

export const UI_LANGUAGES: UiLanguageMeta[] = [
  { code: "en-IN", english: "English", native: "English", short: "EN", htmlLang: "en-IN" },
  { code: "hi-IN", english: "Hindi", native: "हिन्दी", short: "हिन्दी", htmlLang: "hi" },
  { code: "ta-IN", english: "Tamil", native: "தமிழ்", short: "தமிழ்", htmlLang: "ta" },
  { code: "te-IN", english: "Telugu", native: "తెలుగు", short: "తెలుగు", htmlLang: "te" },
  { code: "kn-IN", english: "Kannada", native: "ಕನ್ನಡ", short: "ಕನ್ನಡ", htmlLang: "kn" },
  { code: "ml-IN", english: "Malayalam", native: "മലയാളം", short: "മലയാളം", htmlLang: "ml" },
  { code: "bn-IN", english: "Bengali", native: "বাংলা", short: "বাংলা", htmlLang: "bn" },
  { code: "gu-IN", english: "Gujarati", native: "ગુજરાતી", short: "ગુજરાતી", htmlLang: "gu" },
  { code: "mr-IN", english: "Marathi", native: "मराठी", short: "मराठी", htmlLang: "mr" },
  { code: "pa-IN", english: "Punjabi", native: "ਪੰਜਾਬੀ", short: "ਪੰਜਾਬੀ", htmlLang: "pa" },
  { code: "od-IN", english: "Odia", native: "ଓଡ଼ିଆ", short: "ଓଡ଼ିଆ", htmlLang: "or" },
];

export const UI_LANG_CODES = new Set(UI_LANGUAGES.map((l) => l.code));

export function getUiLanguageMeta(code?: string | null): UiLanguageMeta {
  return UI_LANGUAGES.find((l) => l.code === code) || UI_LANGUAGES[0];
}

export function readStoredUiLang(): string {
  try {
    const saved = localStorage.getItem(UI_LANG_KEY);
    if (saved && UI_LANG_CODES.has(saved)) return saved;
  } catch {}
  return UI_DEFAULT_LANG;
}
