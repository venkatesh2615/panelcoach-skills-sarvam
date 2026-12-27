import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "agent-python"))

from tutor_lang import detect_spoken_language, normalize_lang_code, voice_for  # noqa: E402


class TutorAutoLanguageTests(unittest.TestCase):
    def test_all_indic_scripts_detect_and_switch(self):
        cases = [
            ("यह कैसे काम करता है", None, "hi-IN"),
            ("இது எப்படி வேலை செய்கிறது", None, "ta-IN"),
            ("ఇది ఎలా పనిచేస్తుంది", None, "te-IN"),
            ("ಇದು ಹೇಗೆ ಕೆಲಸ ಮಾಡುತ್ತದೆ", None, "kn-IN"),
            ("ഇത് എങ്ങനെയാണ് പ്രവർത്തിക്കുന്നത്", None, "ml-IN"),
            ("এটি কীভাবে কাজ করে", None, "bn-IN"),
            ("આ કેવી રીતે કામ કરે છે", None, "gu-IN"),
            ("ਇਹ ਕਿਵੇਂ ਕੰਮ ਕਰਦਾ ਹੈ", None, "pa-IN"),
            ("ଏହା କିପରି କାମ କରେ", None, "od-IN"),
        ]
        for text, ev_lang, expected in cases:
            with self.subTest(expected=expected):
                self.assertEqual(detect_spoken_language(text, ev_lang, "en-IN"), expected)

    def test_marathi_and_odia_event_codes(self):
        self.assertEqual(normalize_lang_code("or-IN"), "od-IN")
        self.assertEqual(detect_spoken_language("हे कसे काम करते", "mr-IN", "en-IN"), "mr-IN")
        self.assertEqual(detect_spoken_language("romanized text", "or-IN", "en-IN"), "od-IN")

    def test_sticky_on_short_ack_and_tech_terms(self):
        self.assertEqual(detect_spoken_language("ok", None, "ta-IN"), "ta-IN")
        self.assertEqual(detect_spoken_language("Postgres Redis", None, "ta-IN"), "ta-IN")
        self.assertEqual(detect_spoken_language("200ms", None, "hi-IN"), "hi-IN")
        self.assertEqual(detect_spoken_language("", None, "te-IN"), "te-IN")

    def test_switches_to_english_on_clear_english_sentence(self):
        self.assertEqual(
            detect_spoken_language("Please explain replication lag clearly", "en-IN", "ta-IN"),
            "en-IN",
        )

    def test_voice_mapping_preserves_initial_speaker(self):
        self.assertEqual(voice_for("en-IN", "en-IN", "kalpit_en_edtech"), "kalpit_en_edtech")
        self.assertEqual(voice_for("ta-IN", "en-IN", "kalpit_en_edtech"), "gokul_ta_narration")
        self.assertEqual(voice_for("hi-IN", "en-IN", "kalpit_en_edtech"), "amit_hi_conversational")
        self.assertEqual(voice_for("te-IN", "en-IN", "kalpit_en_edtech"), "dev_en_conversational")
        self.assertEqual(voice_for("od-IN", "en-IN", "kalpit_en_edtech"), "dev_en_conversational")


if __name__ == "__main__":
    unittest.main()
