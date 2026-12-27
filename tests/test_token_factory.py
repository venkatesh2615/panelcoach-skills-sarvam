"""Offline unit tests (plus optional --live probe) for Token Factory & Dictate helpers."""
import asyncio
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "agent-python"))

import token_factory as tf


class DummyResponse:
    def __init__(self, payload):
        self._payload = payload

    def raise_for_status(self):
        pass

    def json(self):
        return self._payload


class DummyClient:
    def __init__(self, handler):
        self._handler = handler
        self.calls = []

    async def post(self, path, json=None, files=None, data=None):
        self.calls.append((path, json, data))
        return DummyResponse(self._handler(path, json, data))

    async def aclose(self):
        pass


class DummyTrace:
    def __init__(self):
        self.events = []

    def emit(self, stage, **fields):
        self.events.append((stage, fields))


class TokenFactoryTest(unittest.TestCase):
    def test_chunk_jd_and_cosine(self):
        jd = "Own distributed Postgres replication.\n\nEnsure failover meets RTO under 5 minutes.\nShort."
        chunks = tf.chunk_jd(jd)
        self.assertEqual(len(chunks), 2)
        self.assertAlmostEqual(tf.cosine_similarity([1.0, 0.0], [1.0, 0.0]), 1.0)
        self.assertAlmostEqual(tf.cosine_similarity([1.0, 0.0], [0.0, 1.0]), 0.0)

    def test_rank_jd_evidence_returns_top_matches(self):
        trace = DummyTrace()
        def handler(path, body, data):
            self.assertEqual(path, "v2/embeddings")
            self.assertEqual(body["model"], "embeddinggemma-2")
            return {
                "data": [
                    {"index": 0, "embedding": [1.0, 0.0, 0.0]},
                    {"index": 1, "embedding": [0.1, 0.9, 0.0]},
                    {"index": 2, "embedding": [0.95, 0.05, 0.0]},
                ],
                "usage": {"prompt_tokens": 42},
            }
        jd = "Design weekly customer newsletters for internal teams.\nEnsure database replication lag stays under 200ms during failover."
        out = asyncio.run(tf.rank_jd_evidence("replication lag failover", jd, top_k=2, trace=trace, turn=2, client=DummyClient(handler)))
        self.assertEqual(len(out), 2)
        self.assertIn("replication lag", out[0]["clause"])
        self.assertEqual(trace.events[0][0], "jd_grounding")
        self.assertEqual(trace.events[0][1]["model"], "embeddinggemma-2")

    def test_gemma4_verify_score_parses_json(self):
        trace = DummyTrace()
        def handler(path, body, data):
            self.assertEqual(path, "v2/chat/completions")
            self.assertEqual(body["model"], "gemma4")
            return {
                "choices": [{"message": {"content": json.dumps({"agrees": True, "confidence": 0.91, "note": "Cites lag metric."})}}],
                "usage": {"prompt_tokens": 110, "completion_tokens": 22},
            }
        out = asyncio.run(tf.gemma4_verify_score("How do you verify failover?", "Check lag < 200ms.", "Reliability", 4, trace=trace, turn=1, client=DummyClient(handler)))
        self.assertTrue(out["agrees"])
        self.assertEqual(out["confidence"], 0.91)
        self.assertEqual(trace.events[0][1]["model"], "gemma4")

    def test_dictate_audio_maps_odia_and_vocab(self):
        cli = DummyClient(lambda p, b, d: {"text": "Clean text.", "transcript": "um clean text", "model": "dictate-v1"})
        out = asyncio.run(tf.dictate_audio(b"RIFF", language_code="od-IN", vocabulary=["Kubernetes"], client=cli))
        self.assertEqual(out["text"], "Clean text.")
        path, _, data = cli.calls[0]
        self.assertEqual(path, "v2/dictate")
        self.assertEqual(data["language_code"], "or-IN")
        self.assertEqual(data["vocabulary"], '["Kubernetes"]')


if __name__ == "__main__":
    unittest.main()
