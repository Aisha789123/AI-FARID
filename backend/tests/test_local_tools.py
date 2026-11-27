import unittest

from app.local_tools import execute_local_tool


class LocalToolTest(unittest.TestCase):
    def test_calculator_returns_decimal_result_and_structured_errors(self):
        self.assertEqual(execute_local_tool("calculator", {"expression": "17 * 24"}), {"value": "408"})
        self.assertEqual(execute_local_tool("calculator", {"expression": "1 / 0"}), {"error": "division_by_zero"})
        self.assertEqual(
            execute_local_tool("calculator", {"expression": "__import__('os')"}),
            {"error": "invalid_expression"},
        )

    def test_unknown_tools_and_malformed_arguments_are_rejected(self):
        for name in ("shell", [], None):
            self.assertEqual(execute_local_tool(name, {}), {"error": "unknown_tool"})
        for arguments in (None, [], {}, {"expression": 1}, {"expression": "1" * 257},
                          {"expression": "1", "extra": True}):
            with self.subTest(arguments=arguments):
                self.assertEqual(execute_local_tool("calculator", arguments), {"error": "invalid_arguments"})

    def test_clock_uses_validated_zone_or_labeled_utc(self):
        self.assertIn("Browser timezone: Europe/Amsterdam",
                      execute_local_tool("current_clock", {"timezone": "Europe/Amsterdam"})["value"])
        self.assertIn("UTC (user timezone unknown)",
                      execute_local_tool("current_clock", {"timezone": "invalid"})["value"])
