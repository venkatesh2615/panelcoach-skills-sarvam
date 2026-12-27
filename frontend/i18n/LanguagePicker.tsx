import { ThemePicker } from "../ThemePicker";
import { useRef } from "react";
import { Check, ChevronDown, Globe, X } from "lucide-react";
import { useI18n } from "./I18nProvider";
import { getUiLanguageMeta, UI_LANGUAGES } from "./languages";
import "./i18n.css";

export function LanguagePicker({ compact = false }: { compact?: boolean }) {
  const { lang, setLang, t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const current = getUiLanguageMeta(lang);

  function openPicker() {
    dialogRef.current?.showModal();
  }

  function pick(code: string) {
    setLang(code);
    dialogRef.current?.close();
  }

  return (
    <>
      <button
        type="button"
        className={`langPill${compact ? " compact" : ""}`}
        onClick={openPicker}
        aria-label={`${t("common.chooseLanguage")}: ${current.english}`}
        title={t("common.chooseLanguage")}
      >
        <Globe size={15} aria-hidden="true" />
        <span className="langPillLabel">{current.short}</span>
        <ChevronDown size={13} aria-hidden="true" />
      </button>

      <ThemePicker />
      <dialog
        ref={dialogRef}
        className="langDialog"
        aria-label={t("common.chooseLanguage")}
        onClick={(e) => {
          if (e.target === dialogRef.current) dialogRef.current.close();
        }}
      >
        <div className="langDialogInner">
          <div className="langDialogHead">
            <div>
              <h2>{t("common.chooseLanguage")}</h2>
              <p>{t("common.chooseLanguageSub")}</p>
            </div>
            <button
              type="button"
              className="langCloseBtn"
              onClick={() => dialogRef.current?.close()}
              aria-label={t("common.close")}
            >
              <X size={18} />
            </button>
          </div>

          <div className="langGrid" role="listbox" aria-label={t("common.language")}>
            {UI_LANGUAGES.map((item) => {
              const active = item.code === lang;
              return (
                <button
                  key={item.code}
                  type="button"
                  role="option"
                  aria-selected={active}
                  className={`langOption${active ? " active" : ""}`}
                  onClick={() => pick(item.code)}
                >
                  <span className="langOptionText">
                    <strong>{item.native}</strong>
                    <small>{item.english}</small>
                  </span>
                  {active && <Check size={16} className="langCheck" aria-hidden="true" />}
                </button>
              );
            })}
          </div>

          <p className="langFootnote">{t("common.keepEnglishNote")}</p>
        </div>
      </dialog>
    </>
  );
}
