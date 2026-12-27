import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";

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
  useEffect(() => {
    const scheme = matchMedia("(prefers-color-scheme: dark)");
    function update() {
      const root = document.documentElement;
      root.dataset.theme = mode === "system" ? (scheme.matches ? "dark" : "light") : mode;
      root.style.colorScheme = root.dataset.theme;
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

  const Icon = mode === "system" ? Monitor : mode === "dark" ? Moon : Sun;
  return (
    <label className="themePicker" title={`Theme · ${mode}`}>
      <Icon size={18} aria-hidden="true" />
      <select aria-label="Theme" value={mode} onChange={e => {
        setMode(e.target.value);
        try { localStorage.setItem(key, e.target.value); } catch {}
      }}>
        <option value="system">System</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>
    </label>
  );
}
