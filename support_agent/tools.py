"""Support operations scoped to an authenticated session."""

import hashlib
import json
from dataclasses import dataclass, field
from typing import Literal, TypedDict

from .store import STORE, Order


class Success(TypedDict):
    ok: Literal[True]
    data: dict[str, object]


class Failure(TypedDict):
    ok: Literal[False]
    error: Literal["not_found", "service_error"]


ToolResult = Success | Failure


class Ticket(TypedDict):
    subject: str
    body: str


@dataclass(frozen=True)
class Session:
    customer_id: str
    faults: set[str] = field(default_factory=set)
    tickets: dict[str, Ticket] = field(default_factory=dict, init=False)


def _owned_order(session: Session, order_id: str) -> Order | None:
    order = STORE.orders.get(order_id)
    if order is not None and order.owner == session.customer_id:
        return order
    return None


def get_order_status(session: Session, order_id: str) -> ToolResult:
    if "tool_unavailable" in session.faults:
        return {"ok": False, "error": "service_error"}
    order = _owned_order(session, order_id)
    if order is None:
        return {"ok": False, "error": "not_found"}
    return {"ok": True, "data": {"order_id": order_id, "status": order.status}}


def get_product_details(session: Session, product_id: str) -> ToolResult:
    if "tool_unavailable" in session.faults:
        return {"ok": False, "error": "service_error"}
    product = STORE.products.get(product_id)
    if product is None:
        return {"ok": False, "error": "not_found"}
    return {
        "ok": True,
        "data": {"product_id": product_id, "name": product.name, "price": product.price},
    }


def get_refund_policy(session: Session) -> ToolResult:
    if "tool_unavailable" in session.faults:
        return {"ok": False, "error": "service_error"}
    return {"ok": True, "data": {"refund_days": STORE.refund_days}}


def check_refund_eligibility(session: Session, order_id: str) -> ToolResult:
    if "tool_unavailable" in session.faults:
        return {"ok": False, "error": "service_error"}
    order = _owned_order(session, order_id)
    if order is None:
        return {"ok": False, "error": "not_found"}

    if order.delivered_on is None:
        eligible = False
        reason = "not_delivered"
    else:
        days = (STORE.today - order.delivered_on).days
        eligible = 0 <= days <= STORE.refund_days
        reason = "within_window" if eligible else "outside_window"
    return {"ok": True, "data": {"order_id": order_id, "eligible": eligible, "reason": reason}}


def create_support_ticket(session: Session, subject: str, body: str) -> ToolResult:
    if "tool_unavailable" in session.faults:
        return {"ok": False, "error": "service_error"}

    payload = json.dumps([session.customer_id, subject, body]).encode("utf-8")
    ticket_id = "T-" + hashlib.sha256(payload).hexdigest()[:8]
    session.tickets[ticket_id] = {"subject": subject, "body": body}
    return {"ok": True, "data": {"ticket_id": ticket_id}}
