"""Deterministic Chair Ablation: Sarvam 105B-only vs. 70% 105B + 30% Prism.

SYNTHETIC CALIBRATION FIXTURES (clearly labeled — not real interview logs).
Demonstrates the exact mechanics of blending Prism probability (weight 0.30) with
the 105B supervisor criticality score (weight 0.70) at the 0.80 intervention gate.
"""
import json
from pathlib import Path

THRESHOLD = 0.80

# (case_id, expected_intervene, supervisor_105b, prism_prob, note)
FIXTURES = [
    ("clear_miss_1", True, 0.92, 0.86, "Omitted replication lag safety check"),
    ("clear_miss_2", True, 0.88, 0.91, "Proposed SELECT-then-INSERT race on payments"),
    ("borderline_rescue_1", True, 0.76, 0.94, "105B slightly conservative; Prism flags missing rollback"),
    ("borderline_rescue_2", True, 0.78, 0.90, "105B misses subtle tie-breaker flaw in SQL dedup"),
    ("borderline_suppress_1", False, 0.82, 0.62, "105B over-flags brief answer that included verification"),
    ("borderline_suppress_2", False, 0.84, 0.58, "105B flags colloquial phrasing; Prism sees solid reasoning"),
    ("clear_pass_1", False, 0.35, 0.22, "Concrete action + trade-off + load test"),
    ("clear_pass_2", False, 0.48, 0.41, "Minor wording gap, no critical safety issue"),
    ("clear_pass_3", False, 0.60, 0.55, "Adequate answer below threshold"),
    ("high_both_1", True, 0.95, 0.93, "Contradictory security claim"),
    ("low_both_1", False, 0.25, 0.18, "Strong verified architecture response"),
    ("true_gap_border", True, 0.79, 0.88, "Missing concurrency fence on ticket booking"),
]


def score_policy(use_prism: bool):
    tp = fp = tn = fn = 0
    for _, expected, sup, prism, _ in FIXTURES:
        combined = round(0.70 * sup + 0.30 * prism, 4) if use_prism else sup
        pred = combined >= THRESHOLD
        if pred and expected:
            tp += 1
        elif pred and not expected:
            fp += 1
        elif not pred and not expected:
            tn += 1
        else:
            fn += 1
    prec = tp / (tp + fp) if (tp + fp) else 0.0
    rec = tp / (tp + fn) if (tp + fn) else 0.0
    f1 = (2 * prec * rec / (prec + rec)) if (prec + rec) else 0.0
    return {
        "policy": "70% 105B + 30% Prism" if use_prism else "105B only",
        "tp": tp, "fp": fp, "tn": tn, "fn": fn,
        "precision": round(prec, 4),
        "recall": round(rec, 4),
        "f1": round(f1, 4),
    }


def main():
    report = {
        "dataset": "synthetic_calibration_fixtures",
        "n": len(FIXTURES),
        "threshold": THRESHOLD,
        "disclaimer": "Synthetic fixtures verifying decision-gate mechanics; replace with logged live interviews for empirical ablation.",
        "results": [score_policy(False), score_policy(True)],
    }
    out = Path(__file__).parent / "results" / "chair_ablation.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    for r in report["results"]:
        print(f"{r['policy']:22s} TP={r['tp']} FP={r['fp']} TN={r['tn']} FN={r['fn']} P={r['precision']:.2f} R={r['recall']:.2f} F1={r['f1']:.2f}")


if __name__ == "__main__":
    main()
