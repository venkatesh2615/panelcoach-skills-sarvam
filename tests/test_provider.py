"""Offline checks for streamed success, permanent failures and bounded retries."""
import sys
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch

import httpx
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "agent-python"))
from provider import SarvamClient


class RetryPolicy(unittest.IsolatedAsyncioTestCase):
    async def test_chat_burst(self):
        async with SarvamClient() as client:
            for _ in range(40):
                self.assertTrue(client.reserve_chat_call(1))
            self.assertFalse(client.reserve_chat_call(60))
            self.assertTrue(client.reserve_chat_call(61))

    async def test_responses(self):
        cases = [(402, "", "", 1), (403, "", "", 1), (422, "", "", 1),
                 (429, "seat_budget_exhausted_error", "", 1),
                 (429, "", "30", 1), (429, "", "3", 2), (503, "", "", 2)]
        for status, code, after, expected in cases:
            with self.subTest(status=status, code=code, after=after):
                calls = []
                def reply(request):
                    calls.append(request.content)
                    if len(calls) == 2:
                        return httpx.Response(200, text="streamed reply")
                    return httpx.Response(status, json={"error":{"code":code}},
                                          headers={"Retry-After":after})
                async with SarvamClient(transport=httpx.MockTransport(reply)) as client:
                    with patch("provider.asyncio.sleep", new_callable=AsyncMock) as wait:
                        async with client.stream("POST","https://example.invalid/", json={"q":"sample"}) as response:
                            self.assertEqual(response.status_code, 200 if expected == 2 else status)
                        self.assertEqual(len(calls), expected)
                        if after == "3":
                            wait.assert_awaited_once_with(3)

if __name__ == "__main__":
    unittest.main()
