"""Unit tests for strict paired KPI metrics and Adaptive vs Guided chair baseline matrix."""
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "agent-python"))

from chair import Chair
from kpi import evaluate_pair


class KpiMetricsTest(unittest.TestCase):
    def test_lateral_swap_is_not_net_improvement(self):
        # Concrete action LOST, Reasoning GAINED, Verification still MISSING -> 33% -> 33%
        out = evaluate_pair(["Action", None, None], [None, "Why", None])
        self.assertEqual(out["before_score"], 33)
        self.assertEqual(out["after_score"], 33)
        self.assertTrue(out["new_evidence"])
        self.assertTrue(out["regression"])
        self.assertFalse(out["net_improvement"])
        self.assertFalse(out["transfer_pass"])

    def test_real_gain_to_mastery(self):
        out = evaluate_pair(["Action", None, None], ["Action", "Why", "Check"])
        self.assertEqual(out["delta"], 67)
        self.assertTrue(out["net_improvement"])
        self.assertFalse(out["regression"])
        self.assertTrue(out["mastery"])
        self.assertTrue(out["transfer_pass"])

    def test_chair_adaptive_vs_guided_matrix(self):
        matrix = [(0.30, False, False), (0.75, True, False), (0.90, True, True)]
        for crit, rh, exp in matrix:
            ca = Chair([dict(id=k, quota=5) for k in "abc"], mode="adaptive")
            ca.choose(1)
            ca.choose(2)
            probe = dict(target="b", raise_hand=rh, criticality=crit, topic="failover", reason="Missing verify")
            self.assertEqual(bool(ca.approve(1, "a", probe, 2)), exp)
            cg = Chair([dict(id=k, quota=5) for k in "abc"], mode="guided")
            cg.choose(1)
            cg.choose(2)
            self.assertTrue(bool(cg.approve(1, "a", probe, 2)))


if __name__ == "__main__":
    unittest.main()
