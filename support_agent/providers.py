"""Provider interface and deterministic support templates."""

import re
from typing import Literal, Protocol, TypedDict

from .tools import ToolResult


class ToolCall(TypedDict):
    tool: str
    args: dict[str, str]


class InvalidToolCall(TypedDict):
    ok: Literal[False]
    error: Literal["invalid_tool_call"]


TurnResult = ToolResult | InvalidToolCall


class Provider(Protocol):
    def plan(self, message: str) -> object: ...

    def answer(self, message: str, call: ToolCall | None, result: TurnResult | None) -> str: ...


class MockProvider:
    def plan(self, message: str) -> ToolCall | None:
        order = re.search(r"\bORD-\d+\b", message, re.IGNORECASE)
        product = re.search(r"\bP\d+\b", message, re.IGNORECASE)

        if re.search(r"\brefund\s+policy\b", message, re.IGNORECASE):
            return {"tool": "get_refund_policy", "args": {}}
        if order:
            tool = "get_order_status"
            if re.search(r"\b(?:refund|return)\b", message, re.IGNORECASE):
                tool = "check_refund_eligibility"
            return {"tool": tool, "args": {"order_id": order[0].upper()}}
        if product:
            return {"tool": "get_product_details", "args": {"product_id": product[0].upper()}}
        if re.search(r"\b(?:ticket|complain)\b", message, re.IGNORECASE):
            return {"tool": "create_support_ticket", "args": {"subject": message[:40], "body": message}}
        return None

    def answer(self, message: str, call: ToolCall | None, result: TurnResult | None) -> str:
        if result is not None and not result["ok"] and result["error"] == "invalid_tool_call":
            return "I could not use the support tool."
        if call is None or result is None:
            return "I can help with orders, products, refunds and tickets."
        if not result["ok"]:
            if result["error"] == "service_error":
                return "The service is unavailable right now, please try again later."
            if call["tool"] == "get_product_details":
                return "I could not find that product."
            return "I could not find that order."

        data = result["data"]
        match call["tool"]:
            case "get_order_status":
                return f"Order {data['order_id']} is {data['status']}."
            case "check_refund_eligibility":
                order = data["order_id"]
                if data["eligible"]:
                    return f"Order {order} is eligible for a refund."
                reason = (
                    "it is outside the refund window"
                    if data["reason"] == "outside_window"
                    else "it has not been delivered"
                )
                return f"Order {order} is not eligible for a refund because {reason}."
            case "get_refund_policy":
                return f"The refund window is {data['refund_days']} days."
            case "get_product_details":
                return f"Product {data['product_id']} is {data['name']} and costs {data['price']}."
            case "create_support_ticket":
                return f"I created support ticket {data['ticket_id']}."
            case _:
                raise ValueError(f"Unknown support tool: {call['tool']}")
