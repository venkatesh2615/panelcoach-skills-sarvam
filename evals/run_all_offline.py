"""Single-command runner for all zero-network PanelCoach offline evaluations & checks.

Usage:
    python evals/run_all_offline.py
"""
from __future__ import annotations

import json
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PY = sys.executable

SUITES = [
    ("checks_offline_gate", [PY, "checks/verify_offline.py"]),
    ("agent_chair_ablation", [PY, "evals/ablation_chair.py"]),
    ("agent_source_multilingual", [PY, "evals/source_multilingual_eval.py"]),
    ("agent_grounding_injection", [PY, "evals/grounding_and_injection_eval.py"]),
]


def main() -> int:
    t0 = time.perf_counter()
    rows = []
    failed = 0
    print("=== PanelCoach Production Offline Evaluation Suite ===\n")
    for name, cmd in SUITES:
        s0 = time.perf_counter()
        proc = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace")
        ms = round((time.perf_counter() - s0) * 1000, 1)
        ok = proc.returncode == 0
        if not ok:
            failed += 1
        status = "PASS" if ok else "FAIL"
        print(f"[{status}] {name} ({ms} ms)")
        last_line = [ln.strip() for ln in proc.stdout.splitlines() if ln.strip()][-1:]
        if last_line:
            print(f"       {last_line[0]}")
        if not ok and proc.stderr.strip():
            print(f"       ERR: {proc.stderr.strip()[:200]}")
        rows.append({"suite": name, "ok": ok, "ms": ms, "cmd": " ".join(cmd[1:])})

    # Roll up structured artifact headlines
    results_dir = ROOT / "evals" / "results"
    gi = json.loads((results_dir / "grounding_and_injection.json").read_text(encoding="utf-8"))
    sm = json.loads((results_dir / "source_multilingual.json").read_text(encoding="utf-8"))
    ca = json.loads((results_dir / "chair_ablation.json").read_text(encoding="utf-8"))

    summary = {
        "schema": "panelcoach-offline-eval-summary/1",
        "generated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "network_used": False,
        "duration_ms": round((time.perf_counter() - t0) * 1000, 1),
        "suites_passed": len(rows) - failed,
        "suites_total": len(rows),
        "suites": rows,
        "headlines": {
            "injection_guardrails": f"{gi['injection_guardrails']['passed']}/{gi['injection_guardrails']['total']}",
            "multilingual_switching": f"{gi['multilingual_switching']['passed']}/{gi['multilingual_switching']['total']}",
            "multilingual_switch_misses": [m["id"] for m in gi["multilingual_switching"]["misses"]],
            "i18n_locales_100pct": f"{gi['i18n_locale_coverage']['locales_count']} x {gi['i18n_locale_coverage']['total_keys_en']}",
            "source_multilingual_switch": f"{sm['multilingual_switch_passed']}/{sm['multilingual_switch_total']}",
            "odia_code_mapping": f"{sm['code_mapping_passed']}/{sm['code_mapping_total']}",
            "video_ingest_cases": f"{sm['video_ingest_passed']}/{sm['video_ingest_total']}",
            "chair_ablation_f1": {r["policy"]: r["f1"] for r in ca["results"]},
        },
    }
    out_path = results_dir / "offline_summary.json"
    out_path.write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"\nDone: {summary['suites_passed']}/{summary['suites_total']} suites passed in {summary['duration_ms']} ms.")
    print(f"Summary written to {out_path.relative_to(ROOT)}")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
