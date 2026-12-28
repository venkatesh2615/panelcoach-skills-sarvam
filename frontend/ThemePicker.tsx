import { useEffect, useState } from "react";
import { MoonStar, Sun } from "lucide-react";

const key = "pc.theme";
function preference() {
  try {
    const value = localStorage.getItem(key);
    if (value === "dark" || value === "light") return value;
  } catch {}
  return "system";
}

export function ThemePicker() {
  const [mode, setMode] = useState<string>(preference);
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === "dark");
  useEffect(() => {
    const scheme = matchMedia("(prefers-color-scheme: dark)");
    function update() {
      const root = document.documentElement;
      root.dataset.theme = mode === "system" ? (scheme.matches ? "dark" : "light") : mode;
      root.style.colorScheme = root.dataset.theme;
      setDark(root.dataset.theme === "dark");
    }
    function sync(event: StorageEvent) {
      if (!event.key || event.key === key) setMode(preference());
    }
    update();
    scheme.addEventListener("change", update);
    window.addEventListener("storage", sync);
    return () => {
      scheme.removeEventListener("change", update);
      window.removeEventListener("storage", sync);
    };
  }, [mode]);

  function choose(value: string) {
    setMode(value);
    try { localStorage.setItem(key, value); } catch {}
  }
  return (
    <button
      type="button" className="themePicker" role="switch"
      aria-label="Dark mode" aria-checked={dark}
      title={`Theme · ${mode} · Shift-click or press Home to follow the system`}
      aria-keyshortcuts="Home"
      onKeyDown={e => { if (e.key === "Home") { e.preventDefault(); choose("system"); } }}
      onClick={e => choose(e.shiftKey ? "system" : dark ? "light" : "dark")}
    >
      <span aria-hidden="true">
        <Sun size={17} />
        <MoonStar size={16} />
      </span>
    </button>
  );
}
