import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.calculator_chat import calculator_reply
from app.main import app, local_reply_stream


class CalculatorChatTest(unittest.TestCase):
    def test_supported_requests(self):
        for question, expected in (
            ("17 × 24", "408"), ("(125 + 75) / 4", "50"), ("12.5 * 8", "100"),
            ("15% of 240", "36"), ("Hoeveel is 2.5% van 80?", "2"),
            ("What is 125 divided by 8?", "15.625"), ("Hoeveel is 25 keer 36?", "900"),
            ("-2 + 3 * 4", "10"),
        ):
            with self.subTest(question=question):
                self.assertEqual(calculator_reply(question), expected)

    def test_narrow_recognition(self):
        for question in ("Explain 1 + 2", "What is 1 + 2 in Python?", "print(2 * 3)",
                         "2026-11-27", "1/2/2027", "2,5 + 3", "2^3", "15%"):
            with self.subTest(question=question):
                self.assertIsNone(calculator_reply(question))

    def test_calculation_errors(self):
        self.assertEqual(calculator_reply("1 / 0"), "Cannot divide by zero.")
        self.assertEqual(calculator_reply("2 ** 2"), "The calculator does not support this expression.")
        self.assertEqual(calculator_reply("1" * 256 + " + 1"), "The expression is too long.")
        self.assertEqual(calculator_reply("1" * 32 + " + 1"), "The calculation is out of range.")

    def test_both_routes_return_local_result_without_model_request(self):
        payload = {"messages": [{"role": "user", "content": "17 × 24"}]}
        with TestClient(app) as client, patch("app.main.generate_reply") as plain, patch("app.main.stream_reply") as stream:
            self.assertEqual(client.post("/chat", json=payload).json(), {"reply": "408", "truncated": False})
            self.assertEqual(client.post("/chat/stream", json=payload).text.splitlines(), [
                '{"context_messages": 1, "context_shortened": false}',
                '{"text": "408"}',
                '{"done": true, "truncated": false}',
            ])
            plain.assert_not_called()
            stream.assert_not_called()


class LocalStreamTest(unittest.IsolatedAsyncioTestCase):
    async def test_stream_can_be_closed_before_answer(self):
        stream = local_reply_stream("408", 1)
        self.assertIn("context_messages", await anext(stream))
        await stream.aclose()
        with self.assertRaises(StopAsyncIteration):
            await anext(stream)
