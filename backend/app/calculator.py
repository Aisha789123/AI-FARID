"""Bounded decimal arithmetic for a future local calculator tool."""

import ast
import operator
import re
from decimal import Context, Decimal, DecimalException, localcontext
from typing import Literal, TypedDict

MAX_EXPRESSION_LENGTH = 256
MAX_DEPTH = 32
MAX_MAGNITUDE = Decimal("1e30")
OPERATORS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
}
ErrorCode = Literal["invalid_expression", "too_complex", "out_of_range", "division_by_zero"]


class CalculatorResult(TypedDict):
    value: str


class CalculatorFailure(TypedDict):
    error: ErrorCode


class ArithmeticErrorCode(Exception):
    def __init__(self, code: ErrorCode):
        self.code = code
        super().__init__(code)


def evaluate(node: ast.AST, source: str, depth: int = 0) -> Decimal:
    if depth > MAX_DEPTH:
        raise ArithmeticErrorCode("too_complex")
    if isinstance(node, ast.Constant) and type(node.value) in (int, float):
        value = Decimal(ast.get_source_segment(source, node))
    elif isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):
        operand = evaluate(node.operand, source, depth + 1)
        value = operand.copy_negate() if isinstance(node.op, ast.USub) else operand
    elif isinstance(node, ast.BinOp) and type(node.op) in OPERATORS:
        left = evaluate(node.left, source, depth + 1)
        right = evaluate(node.right, source, depth + 1)
        if isinstance(node.op, ast.Div) and right.is_zero():
            raise ArithmeticErrorCode("division_by_zero")
        value = OPERATORS[type(node.op)](left, right)
    else:
        raise ArithmeticErrorCode("invalid_expression")
    if value.copy_abs() > MAX_MAGNITUDE:
        raise ArithmeticErrorCode("out_of_range")
    return value


def calculate_expression(expression: str) -> CalculatorResult | CalculatorFailure:
    if len(expression) > MAX_EXPRESSION_LENGTH:
        return {"error": "too_complex"}
    source = expression.strip()
    if not source or not re.fullmatch(r"[0-9.+*/() \t-]+", source):
        return {"error": "invalid_expression"}
    try:
        tree = ast.parse(source, mode="eval")
        with localcontext(Context(prec=34)):
            value = evaluate(tree.body, source)
            return {"value": "0" if value.is_zero() else format(value.normalize(), "f")}
    except ArithmeticErrorCode as error:
        return {"error": error.code}
    except DecimalException:
        return {"error": "out_of_range"}
    except SyntaxError:
        return {"error": "invalid_expression"}
