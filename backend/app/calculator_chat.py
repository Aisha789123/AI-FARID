"""Recognize standalone arithmetic without interpreting ordinary chat as math."""

import re

from app.calculator import MAX_EXPRESSION_LENGTH
from app.local_tools import execute_local_tool

NUMBER = r"[+-]?(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)"
PERCENT = re.compile(rf"({NUMBER})\s*%\s+(?:of|van)\s+({NUMBER})", re.I)
WORD_OPERATION = re.compile(
    rf"({NUMBER})\s+(divided by|multiplied by|times|gedeeld door|keer|plus|min)\s+({NUMBER})", re.I,
)
OPERATOR = {"divided by": "/", "gedeeld door": "/", "multiplied by": "*", "times": "*",
            "keer": "*", "plus": "+", "min": "-"}
PREFIX = re.compile(r"^(what is|how much is|hoeveel is|wat is|bereken|calculate)\s+", re.I)
SYMBOLS = str.maketrans({"×": "*", "÷": "/", "−": "-"})
ARITHMETIC = re.compile(r"[0-9.+*/() \t-]+")
DATE_LIKE = re.compile(r"[0-9]+[-/.][0-9]+[-/.][0-9]+")
ERRORS = {
    "division_by_zero": ("Cannot divide by zero.", "Delen door nul kan niet."),
    "invalid_expression": ("The calculator does not support this expression.", "Deze som wordt niet ondersteund."),
    "invalid_arguments": ("The expression is too long.", "De som is te lang."),
    "too_complex": ("The expression is too complex.", "De som is te complex."),
    "out_of_range": ("The calculation is out of range.", "De berekening valt buiten het toegestane bereik."),
}


def calculator_reply(message: str) -> str | None:
    question = message.strip()
    prefix = PREFIX.match(question)
    dutch = bool(prefix and prefix[1].lower() in {"hoeveel is", "wat is", "bereken"})
    expression = PREFIX.sub("", question).removesuffix("?").strip().translate(SYMBOLS)
    if percent := PERCENT.fullmatch(expression):
        expression = f"({percent[1]} / 100) * ({percent[2]})"
    elif operation := WORD_OPERATION.fullmatch(expression):
        expression = f"{operation[1]} {OPERATOR[operation[2].lower()]} {operation[3]}"
    elif (not ARITHMETIC.fullmatch(expression) or DATE_LIKE.fullmatch(expression)
          or not re.search(r"[0-9].*[-+*/]", expression)):
        return None
    if len(expression) > MAX_EXPRESSION_LENGTH:
        return ERRORS["invalid_arguments"][dutch]
    result = execute_local_tool("calculator", {"expression": expression})
    if "value" in result:
        return result["value"]
    return ERRORS.get(result["error"], ERRORS["invalid_expression"])[dutch]
