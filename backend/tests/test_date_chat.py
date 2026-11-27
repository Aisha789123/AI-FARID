import unittest
from datetime import datetime, timezone
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.date_chat import date_reply
from app.main import app


class DateChatTest(unittest.TestCase):
    def test_weekday_and_leap_year(self):
        self.assertEqual(date_reply("Which weekday is 1 January 2027?", None), "Friday")
        self.assertEqual(date_reply("Welke dag is 29 februari 2028?", None), "dinsdag")
        self.assertEqual(date_reply("Which weekday is 2026-02-29?", None), "That date is invalid or out of range.")
        self.assertIsNone(date_reply("Which weekday is 01/02/2027?", None))

    def test_days_between_excludes_inclusive_endpoint_counting(self):
        self.assertEqual(date_reply(
            "Hoeveel dagen zitten er tussen 27 november 2026 en 1 januari 2027?", None,
        ), "35 dagen")
        self.assertEqual(date_reply("How many days are between 2028-03-01 and 2028-02-29?", None), "1 day")
        self.assertEqual(date_reply("How many days are between 2028-03-01 and 2028-03-01?", None), "0 days")

    def test_relative_dates_use_local_calendar_at_midnight(self):
        now = datetime(2026, 12, 31, 23, tzinfo=timezone.utc)
        self.assertEqual(date_reply("Welke datum is het over 30 dagen?", "Europe/Amsterdam", now), "2027-01-31")
        self.assertEqual(date_reply("What date was it 14 days ago?", "Europe/Amsterdam", now), "2026-12-18")
        self.assertEqual(date_reply("What date was it yesterday?", "Europe/Amsterdam", now), "2026-12-31")
        self.assertEqual(date_reply("What date is it tomorrow?", "invalid", now), "2027-01-01 (UTC)")

    def test_offsets_are_calendar_days_across_daylight_saving(self):
        now = datetime(2026, 3, 28, 22, 30, tzinfo=timezone.utc)
        self.assertEqual(date_reply("Welke datum is het morgen?", "Europe/Amsterdam", now), "2026-03-29")
        self.assertEqual(date_reply("Welke datum is het over 4 dagen?", "Europe/Amsterdam", now), "2026-04-01")

    def test_both_chat_routes_return_deterministic_weekday(self):
        payload = {"messages": [{"role": "user", "content": "Which weekday is 1 January 2027?"}]}
        with TestClient(app) as client, patch("app.main.generate_reply") as plain, patch("app.main.stream_reply") as stream:
            self.assertEqual(client.post("/chat", json=payload).json()["reply"], "Friday")
            self.assertIn('{"text": "Friday"}', client.post("/chat/stream", json=payload).text.splitlines())
            plain.assert_not_called()
            stream.assert_not_called()
