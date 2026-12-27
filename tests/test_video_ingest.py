import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "agent-python"))

from video_ingest import extract_youtube_id, format_mmss, group_segments_to_chunks, parse_mmss  # noqa: E402


class VideoIngestUnitTests(unittest.TestCase):
    def test_extract_youtube_id_valid_and_invalid(self):
        self.assertEqual(extract_youtube_id("https://www.youtube.com/watch?v=jNQXAC9IVRw"), "jNQXAC9IVRw")
        self.assertEqual(extract_youtube_id("https://youtu.be/jNQXAC9IVRw?t=10"), "jNQXAC9IVRw")
        self.assertEqual(extract_youtube_id("https://youtube.com/shorts/jNQXAC9IVRw"), "jNQXAC9IVRw")
        self.assertIsNone(extract_youtube_id("https://example.com/watch?v=jNQXAC9IVRw"))
        self.assertIsNone(extract_youtube_id("https://youtu.be/bad"))

    def test_timestamp_roundtrip(self):
        self.assertEqual(format_mmss(0), "00:00")
        self.assertEqual(format_mmss(125), "02:05")
        self.assertEqual(format_mmss(3661), "1:01:01")
        self.assertEqual(parse_mmss("02:05"), 125)
        self.assertEqual(parse_mmss("1:01:01"), 3661)
        self.assertIsNone(parse_mmss("99"))

    def test_group_segments_merges_and_cleans_brackets(self):
        segs = [
            {"start": 2, "text": "[Music] Welcome to distributed systems."},
            {"start": 8, "text": "Today we cover replication lag."},
        ]
        chunks = group_segments_to_chunks(segs)
        self.assertEqual(len(chunks), 1)
        self.assertEqual(chunks[0]["ref"], "00:02")
        self.assertNotIn("[Music]", chunks[0]["text"])
        self.assertIn("replication lag", chunks[0]["text"])


if __name__ == "__main__":
    unittest.main()
