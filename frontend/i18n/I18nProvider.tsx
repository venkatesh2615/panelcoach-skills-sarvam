import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { getUiLanguageMeta, readStoredUiLang, UI_DEFAULT_LANG, UI_LANG_CODES, UI_LANG_KEY } from "./languages";
import en from "./locales/en-IN.json";
import hi from "./locales/hi-IN.json";
import ta from "./locales/ta-IN.json";
import te from "./locales/te-IN.json";
import kn from "./locales/kn-IN.json";
import ml from "./locales/ml-IN.json";
import bn from "./locales/bn-IN.json";
import gu from "./locales/gu-IN.json";
import mr from "./locales/mr-IN.json";
import pa from "./locales/pa-IN.json";
import od from "./locales/od-IN.json";

type Dict = Record<string, string>;

const DICTS: Record<string, Dict> = {
  "en-IN": en,
  "hi-IN": hi,
  "ta-IN": ta,
  "te-IN": te,
  "kn-IN": kn,
  "ml-IN": ml,
  "bn-IN": bn,
  "gu-IN": gu,
  "mr-IN": mr,
  "pa-IN": pa,
  "od-IN": od,
};

interface I18nCtx {
  lang: string;
  setLang: (code: string) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

const fallbackT = (key: string, vars?: Record<string, string | number>) => {
  let out = (en as Dict)[key] || key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      out = out.replaceAll(`{${k}}`, String(v));
    }
  }
  return out;
};

const I18nContext = createContext<I18nCtx>({
  lang: UI_DEFAULT_LANG,
  setLang: () => {},
  t: fallbackT,
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<string>(() => readStoredUiLang());

  useEffect(() => {
    const meta = getUiLanguageMeta(lang);
    document.documentElement.lang = meta.htmlLang;
  }, [lang]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === UI_LANG_KEY && e.newValue && UI_LANG_CODES.has(e.newValue)) {
        setLangState(e.newValue);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const setLang = (code: string) => {
    const next = UI_LANG_CODES.has(code) ? code : UI_DEFAULT_LANG;
    setLangState(next);
    try {
      localStorage.setItem(UI_LANG_KEY, next);
    } catch {}
    window.dispatchEvent(new CustomEvent("pc-ui-lang", { detail: next }));
  };

  const value = useMemo<I18nCtx>(() => {
    const active = DICTS[lang] || en;
    return {
      lang,
      setLang,
      t: (key, vars) => {
        let out = active[key] || (en as Dict)[key] || key;
        if (vars) {
          for (const [k, v] of Object.entries(vars)) {
            out = out.replaceAll(`{${k}}`, String(v));
          }
        }
        return out;
      },
    };
  }, [lang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
