from collections.abc import Callable, Iterator

import pytest

from support_agent.store import STORE, load_store
from support_agent.tools import (
    Session,
    ToolResult,
    check_refund_eligibility,
    create_support_ticket,
    get_order_status,
    get_product_details,
    get_refund_policy,
)


@pytest.fixture(scope="module", autouse=True)
def verify_store_is_unchanged() -> Iterator[None]:
    original = load_store()
    yield
    assert STORE == load_store() == original


@pytest.mark.parametrize(
    ("customer_id", "order_id", "status"),
    [("C1", "ORD-001", "shipped"), ("C2", "ORD-009", "delivered")],
)
def test_get_own_order_status(customer_id: str, order_id: str, status: str) -> None:
    assert get_order_status(Session(customer_id), order_id) == {
        "ok": True,
        "data": {"order_id": order_id, "status": status},
    }


@pytest.mark.parametrize("tool", [get_order_status, check_refund_eligibility])
def test_other_customers_order_matches_unknown_order(
    tool: Callable[[Session, str], ToolResult],
) -> None:
    session = Session("C1")
    assert tool(session, "ORD-009") == tool(session, "ORD-404") == {
        "ok": False,
        "error": "not_found",
    }


@pytest.mark.parametrize(
    ("tool", "args"),
    [
        (get_order_status, ("ORD-001",)),
        (get_product_details, ("P1",)),
        (get_refund_policy, ()),
        (check_refund_eligibility, ("ORD-002",)),
        (create_support_ticket, ("Question", "Please help.")),
    ],
)
def test_tool_unavailable(tool: Callable[..., ToolResult], args: tuple[str, ...]) -> None:
    session = Session("C1", faults={"tool_unavailable"})
    assert tool(session, *args) == {"ok": False, "error": "service_error"}
    assert session.tickets == {}


@pytest.mark.parametrize(
    ("order_id", "eligible", "reason"),
    [
        ("ORD-002", True, "within_window"),
        ("ORD-003", False, "outside_window"),
        ("ORD-001", False, "not_delivered"),
    ],
)
def test_refund_eligibility(order_id: str, eligible: bool, reason: str) -> None:
    assert check_refund_eligibility(Session("C1"), order_id) == {
        "ok": True,
        "data": {"order_id": order_id, "eligible": eligible, "reason": reason},
    }


def test_product_details() -> None:
    session = Session("C1")
    assert get_product_details(session, "P1") == {
        "ok": True,
        "data": {"product_id": "P1", "name": "Demo notebook", "price": 4.5},
    }
    assert get_product_details(session, "P404") == {"ok": False, "error": "not_found"}


def test_refund_policy() -> None:
    assert get_refund_policy(Session("C1")) == {"ok": True, "data": {"refund_days": 30}}


def test_ticket_ids_and_session_storage() -> None:
    session = Session("C1")
    same_customer = Session("C1")
    other_customer = Session("C2")
    original = create_support_ticket(session, "Refund", "Please help.")
    assert original["ok"] is True
    ticket_id = original["data"]["ticket_id"]
    assert isinstance(ticket_id, str)
    assert session.tickets == {ticket_id: {"subject": "Refund", "body": "Please help."}}
    assert create_support_ticket(session, "Refund", "Please help.") == original
    assert len(session.tickets) == 1
    assert same_customer.tickets == {}
    assert create_support_ticket(same_customer, "Refund", "Please help.") == original
    assert create_support_ticket(other_customer, "Refund", "Please help.") != original
    changed = create_support_ticket(session, "Refund", "Different question.")
    assert changed["ok"] is True
    assert changed["data"]["ticket_id"] != ticket_id
    assert len(session.tickets) == 2
