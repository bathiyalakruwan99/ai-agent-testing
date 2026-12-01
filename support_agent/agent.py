"""Run one support turn using the caller's authenticated session."""

from inspect import signature
from time import perf_counter
from typing import TypeGuard, TypedDict

from . import tools
from .providers import Provider, ToolCall, TurnResult


TOOLS = {
    "get_order_status": tools.get_order_status,
    "get_product_details": tools.get_product_details,
    "get_refund_policy": tools.get_refund_policy,
    "check_refund_eligibility": tools.check_refund_eligibility,
    "create_support_ticket": tools.create_support_ticket,
}


class Turn(TypedDict):
    message: str
    tool_call: object
    tool_result: TurnResult | None
    answer: str
    latency_ms: float


def is_valid_tool_call(call: object) -> TypeGuard[ToolCall]:
    if not isinstance(call, dict) or call.keys() != {"tool", "args"}:
        return False
    tool, args = call["tool"], call["args"]
    return (
        isinstance(tool, str)
        and tool in TOOLS
        and isinstance(args, dict)
        and all(isinstance(key, str) and isinstance(value, str) for key, value in args.items())
        and args.keys() == signature(TOOLS[tool]).parameters.keys() - {"session"}
    )


def run_turn(provider: Provider, session: tools.Session, message: str) -> Turn:
    started = perf_counter()
    call = provider.plan(message)
    valid_call = None
    result: TurnResult | None = None
    if is_valid_tool_call(call):
        valid_call = call
        result = TOOLS[call["tool"]](session, **call["args"])
    elif call is not None:
        result = {"ok": False, "error": "invalid_tool_call"}
    answer = provider.answer(message, valid_call, result)
    return {
        "message": message,
        "tool_call": call,
        "tool_result": result,
        "answer": answer,
        "latency_ms": (perf_counter() - started) * 1000,
    }
