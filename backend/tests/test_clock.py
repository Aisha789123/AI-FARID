import unittest
from datetime import datetime, timezone

from app import ai
from app.clock import clock_context


class ClockTest(unittest.TestCase):
    def test_local_midnight_changes_date_weekday_and_calendar_neighbors(self):
        before = clock_context("Europe/Amsterdam", datetime(2026, 12, 31, 22, 59, tzinfo=timezone.utc))
        after = clock_context("Europe/Amsterdam", datetime(2026, 12, 31, 23, tzinfo=timezone.utc))
        self.assertIn("Thursday 2026-12-31T23:59+01:00", before)
        self.assertIn("Friday 2027-01-01T00:00+01:00", after)
        self.assertIn("Yesterday: 2026-12-31. Tomorrow: 2027-01-02.", after)

    def test_daylight_saving_transition_skips_an_hour(self):
        before = clock_context("Europe/Amsterdam", datetime(2026, 3, 29, 0, 59, tzinfo=timezone.utc))
        after = clock_context("Europe/Amsterdam", datetime(2026, 3, 29, 1, tzinfo=timezone.utc))
        self.assertIn("T01:59+01:00", before)
        self.assertIn("T03:00+02:00", after)

    def test_unknown_or_invalid_timezone_uses_labeled_utc_fallback(self):
        now = datetime(2026, 11, 26, 12, 30, tzinfo=timezone.utc)
        for invalid in (None, "", "../../etc/passwd", "Europe/Missing", "UTC\nBreak"):
            with self.subTest(invalid=invalid):
                self.assertIn("UTC (user timezone unknown)): Thursday 2026-11-26T12:30+00:00",
                              clock_context(invalid, now))

    def test_prompt_with_clock_is_charged_against_history_budget(self):
        prompt = ai.SYSTEM_PROMPT + "\n\n" + clock_context("UTC", datetime(2026, 11, 26, tzinfo=timezone.utc))
        budget = ai.CONTEXT_TOKENS - ai.REPLY_TOKENS - ai.estimate_tokens(prompt)
        message = {"role": "user", "content": "1" * (budget - ai.MESSAGE_OVERHEAD)}
        self.assertEqual(ai.fit_context([message], prompt), ([message], False))
        with self.assertRaises(ai.AIError) as error:
            ai.fit_context([{**message, "content": message["content"] + "1"}], prompt)
        self.assertEqual(error.exception.status_code, 413)
