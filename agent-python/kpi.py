"""Unified Resolution 04 paired learning KPI metrics.

Matches the learner dashboard's strict net-improvement rule (`after_score > before_score`)
while separately reporting `new_evidence`, `regression`, `mastery`, and `transfer_pass`.
"""


def _score(evidence: list) -> int:
    return round(100 * sum(1 for item in evidence[:3] if item is not None) / 3)


def evaluate_pair(first_evidence: list, second_evidence: list) -> dict:
    """Compute strict paired KPI metrics without counting lateral swaps as improvement."""
    e1 = [first_evidence[i] if i < len(first_evidence) else None for i in range(3)]
    e2 = [second_evidence[i] if i < len(second_evidence) else None for i in range(3)]
    before = _score(e1)
    after = _score(e2)
    gained = [i for i in range(3) if e1[i] is None and e2[i] is not None]
    lost = [i for i in range(3) if e1[i] is not None and e2[i] is None]
    return {
        "before_score": before,
        "after_score": after,
        "delta": after - before,
        "net_improvement": after > before,
        "new_evidence": bool(gained),
        "regression": bool(lost),
        "gained_indices": gained,
        "lost_indices": lost,
        "mastery": after == 100,
        "transfer_pass": after >= 67 and after > before,
    }
