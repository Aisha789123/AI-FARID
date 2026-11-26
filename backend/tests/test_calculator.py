import unittest

from app.calculator import calculate_expression


class CalculatorTest(unittest.TestCase):
    def test_basic_arithmetic_and_precedence(self):
        for expression, expected in {
            "2 + 3 * 4": "14", "(2 + 3) * 4": "20", "9 - 4 - 2": "3",
            "-(3 + 2) / 2": "-2.5", ".1 + 0.20": "0.3", "6 / -3": "-2",
            "1 / 3": "0.3333333333333333333333333333333333", "-0": "0",
        }.items():
            with self.subTest(expression=expression):
                self.assertEqual(calculate_expression(expression), {"value": expected})

    def test_division_by_zero(self):
        self.assertEqual(calculate_expression("1 / (2 - 2)"), {"error": "division_by_zero"})
        self.assertEqual(calculate_expression("0 / -0"), {"error": "division_by_zero"})

    def test_invalid_unsupported_and_malicious_inputs(self):
        for expression in ("", "1 +", "2 ** 3", "2 // 3", "2 % 3", "1e9", "1,2", "2(3)",
                           "__import__('os').system('echo unsafe')", "1; print(1)", "1\n+2"):
            with self.subTest(expression=expression):
                self.assertEqual(calculate_expression(expression), {"error": "invalid_expression"})

    def test_bounds_apply_to_literals_intermediate_results_and_expression_complexity(self):
        self.assertEqual(calculate_expression("9" * 31), {"error": "out_of_range"})
        self.assertEqual(calculate_expression("1" + "0" * 30 + " * 2 / 2"), {"error": "out_of_range"})
        self.assertEqual(calculate_expression("1" * 257), {"error": "too_complex"})
        self.assertEqual(calculate_expression("+" * 40 + "1"), {"error": "too_complex"})
