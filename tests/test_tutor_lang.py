import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "agent-python"))

from tutor_lang import (  # noqa: E402
    detect_spoken_language,
    normalize_lang_code,
    to_stt_lang,
    to_tts_lang,
    voice_for,
)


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

    def test_marathi_hindi_and_odia_codes(self):
        self.assertEqual(normalize_lang_code("or-IN"), "od-IN")
        self.assertEqual(to_stt_lang("od-IN"), "or-IN")
        self.assertEqual(to_tts_lang("or-IN"), "od-IN")
        self.assertEqual(detect_spoken_language("हे कसे काम करते आणि मला सांगा", None, "en-IN"), "mr-IN")
        self.assertEqual(detect_spoken_language("प्रणालीमध्ये वेळ लागतो", None, "hi-IN"), "mr-IN")
        self.assertEqual(detect_spoken_language("romanized text", "or-IN", "en-IN"), "od-IN")

    def test_sticky_on_short_ack_tech_terms_and_code_mixing(self):
        self.assertEqual(detect_spoken_language("ok", None, "ta-IN"), "ta-IN")
        self.assertEqual(detect_spoken_language("Postgres Redis Kubernetes cache latency", None, "ta-IN"), "ta-IN")
        self.assertEqual(detect_spoken_language("Postgres aur Redis use karke cache kaise banaye", "en-IN", "hi-IN"), "hi-IN")
        self.assertEqual(detect_spoken_language("idhu epadi Postgres la work pannalam sollunga", "en-IN", "ta-IN"), "ta-IN")
        self.assertEqual(detect_spoken_language("200ms", None, "hi-IN"), "hi-IN")
        self.assertEqual(detect_spoken_language("", None, "te-IN"), "te-IN")

    def test_explicit_switch_phrases(self):
        self.assertEqual(detect_spoken_language("Tamil-la sollunga", None, "en-IN"), "ta-IN")
        self.assertEqual(detect_spoken_language("Hindi mein samjhao", None, "ta-IN"), "hi-IN")
        self.assertEqual(detect_spoken_language("Switch to English please", None, "ta-IN"), "en-IN")

    def test_switches_to_english_on_clear_english_sentence(self):
        self.assertEqual(
            detect_spoken_language("I would verify that the transaction is stored before returning the response", "en-IN", "ta-IN"),
            "en-IN",
        )

    def test_voice_mapping_preserves_initial_speaker(self):
        self.assertEqual(voice_for("en-IN", "en-IN", "kalpit_en_edtech"), "kalpit_en_edtech")
        self.assertEqual(voice_for("ta-IN", "en-IN", "kalpit_en_edtech"), "vijay_ta_narration")
        self.assertEqual(voice_for("hi-IN", "en-IN", "kalpit_en_edtech"), "amit_hi_conversational")
        self.assertEqual(voice_for("hi-IN", "en-IN", "simran_en_customer"), "kavya_hi_conversational")
        self.assertEqual(voice_for("od-IN", "en-IN", "kalpit_en_edtech"), "dev_en_conversational")
        self.assertEqual(voice_for("od-IN", "en-IN", "simran_en_customer"), "simran_en_customer")


if __name__ == "__main__":
    unittest.main()
