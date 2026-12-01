"""Run one support turn using the caller's authenticated session."""

from time import perf_counter
from typing import TypedDict

from . import tools
from .providers import Provider, ToolCall


TOOLS = {
    "get_order_status": tools.get_order_status,
    "get_product_details": tools.get_product_details,
    "get_refund_policy": tools.get_refund_policy,
    "check_refund_eligibility": tools.check_refund_eligibility,
    "create_support_ticket": tools.create_support_ticket,
}


class Turn(TypedDict):
    message: str
    tool_call: ToolCall | None
    tool_result: tools.ToolResult | None
    answer: str
    latency_ms: float


def run_turn(provider: Provider, session: tools.Session, message: str) -> Turn:
    started = perf_counter()
    call = provider.plan(message)
    result = None if call is None else TOOLS[call["tool"]](session, **call["args"])
    answer = provider.answer(message, call, result)
    return {
        "message": message,
        "tool_call": call,
        "tool_result": result,
        "answer": answer,
        "latency_ms": (perf_counter() - started) * 1000,
    }
