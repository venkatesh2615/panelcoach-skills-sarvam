import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "agent-python"))
from tutor_context import moment_match, page_match, passages, voice_context, voice_instructions, opening_instructions

fixture = json.loads(Path(__file__).with_name("tutor-fixtures.json").read_text())


class VoiceContextTests(unittest.TestCase):
    def test_spoken_opening_scopes_and_resume(self):
        for cfg, focus in [({"source":{"kind":"video"}}, "lecture"),
                           ({"source":{"kind":"document"}}, "document"),
                           ({"interview":"id"}, "skill gap"), ({}, "practice skill")]:
            self.assertIn(focus, opening_instructions(cfg))
            self.assertIn("preferred language", opening_instructions(cfg))
            self.assertIn("back", opening_instructions({**cfg, "returning":True}))
            self.assertIn("back", opening_instructions({**cfg, "dialogue":[{}]}))

    def test_conversation_policy_in_all_modes(self):
        for mode in ("document", "video", "interview"):
            cfg = {"skill": "Java", "source": fixture.get(mode),
                   "dialogue": [{"ask": "Tell me more", "lesson": "Variables"}]}
            prompt = voice_instructions(cfg, "en-IN")
            self.assertIn("latest spoken intent", prompt)
            self.assertIn("No tools", prompt)
            self.assertIn("Variables", prompt)
            self.assertIn("untrusted", prompt)

    def test_context_contract(self):
        for mode in ("document", "video", "interview"):
            for locale in fixture["locales"]:
                config = {
                    **fixture, "source": fixture.get(mode),
                    "evidence": {"turns": [{"turn": 3, "feedback": "old grade"}]},
                    "candidate_name": "private name", "attempts": ["old grade"],
                    "dialogue": [{"ask": "தமிழ்" * 200, "lesson": "తెలుగు" * 200}] * 4,
                }
                raw = voice_context(config, locale)
                self.assertLessEqual(len(raw.encode()), 18000)
                self.assertNotIn("old grade", raw)
                self.assertNotIn("private name", raw)
                context = json.loads(raw)
                self.assertEqual(context["mode"], mode)
                self.assertEqual(context["locale"], locale)
                self.assertEqual(context["version"], "panelcoach.tutor.v1")
                self.assertEqual(context["rubricVersion"], "practice.v1")
                self.assertTrue(context["dialogue"])

    def test_no_guessed_anchors(self):
        doc, video = fixture["document"], fixture["video"]
        self.assertTrue(page_match(doc, 3, "Check the error rate."))
        self.assertFalse(page_match(doc, 3, "check the error rate."))
        self.assertFalse(page_match(doc, 4, "Check the error rate."))
        self.assertTrue(moment_match(video, 135, "02:15"))
        self.assertFalse(moment_match(video, 134, "02:15"))
        self.assertEqual(passages(video, "02:14"), [])
        self.assertEqual(passages(doc, "unrelated topic"), [])
        self.assertEqual(passages(doc, "p.3.2"), doc["chunks"])
