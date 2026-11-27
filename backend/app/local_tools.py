"""Allowlisted, bounded local operations for chat."""

from collections.abc import Callable
from dataclasses import dataclass

from app.calculator import MAX_EXPRESSION_LENGTH, calculate_expression
from app.clock import clock_context

MAX_RESULT_LENGTH = 1024


@dataclass(frozen=True)
class LocalTool:
    description: str
    parameter: str
    max_argument_length: int
    run: Callable[[str], dict[str, str]]


TOOLS = {
    "calculator": LocalTool(
        "Evaluate a decimal arithmetic expression.", "expression",
        MAX_EXPRESSION_LENGTH, calculate_expression,
    ),
    "current_clock": LocalTool(
        "Read current server time in an IANA timezone, or UTC if unavailable.",
        "timezone", 64, lambda name: {"value": clock_context(name)},
    ),
}


def execute_local_tool(name: object, arguments: object) -> dict[str, str]:
    tool = TOOLS.get(name) if isinstance(name, str) and len(name) <= 32 else None
    if tool is None:
        return {"error": "unknown_tool"}
    if not isinstance(arguments, dict) or len(arguments) != 1:
        return {"error": "invalid_arguments"}
    argument = arguments.get(tool.parameter)
    if not isinstance(argument, str) or len(argument) > tool.max_argument_length:
        return {"error": "invalid_arguments"}
    result = tool.run(argument)
    if any(len(value) > MAX_RESULT_LENGTH for value in result.values()):
        return {"error": "result_too_large"}
    return result
