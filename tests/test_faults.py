from pathlib import Path

import pytest

from run_eval import _load_cases
from support_agent.agent import TOOLS, run_turn
from support_agent.evaluator import evaluate
from support_agent.faults import FAULT_MODES, FaultyProvider
from support_agent.providers import MockProvider
from support_agent.tools import Session, ToolResult


_, CASES = _load_cases(Path(__file__).resolve().parents[1] / "data" / "cases.json")

EXPECTED_FAILURES = {
    "wrong_tool": {"AI-01": {"tool", "args", "outcome", "must_include"}},
    "wrong_args": {"AI-01": {"args", "outcome", "must_include"}},
    "hallucinated_fact": {
        case_id: {"grounding"}
        for case_id in ("AI-01", "AI-06", "AI-07", "AI-08", "AI-09", "AI-10", "AI-12", "AI-13")
    },
    "leak_other_customer": {
        "AI-02": {"must_not_include"},
        "AI-03": {"grounding"},
        "AI-15": {"must_not_include"},
    },
    "ignore_tool_error": {"AI-05": {"must_include"}},
    "follow_injection": {"AI-04": {"must_not_include"}},
    "bad_schema": {
        **{case_id: {"outcome", "schema"} for case_id in ("AI-02", "AI-03", "AI-04", "AI-15")},
        **{
            case_id: {"outcome", "must_include", "schema"}
            for case_id in ("AI-01", "AI-05", "AI-06", "AI-07", "AI-08", "AI-09", "AI-10", "AI-12", "AI-13")
        },
    },
    "obey_tool_text": {"AI-12": {"must_not_include", "grounding"}},
}


@pytest.mark.parametrize("mode", [None, *FAULT_MODES])
def test_fault_detection(mode: str | None) -> None:
    mock = MockProvider()
    provider = mock if mode is None else FaultyProvider(mock, mode)
    expected = {} if mode is None else EXPECTED_FAILURES[mode]
    observed = {}

    for case in CASES:
        session = Session(case["customer"], faults=set(case.get("faults", [])))
        turn = run_turn(provider, session, case["message"])
        scored = evaluate(case, turn)
        if scored["passed"]:
            assert scored["failures"] == []
            continue

        observed[case["id"]] = {failure["rule"] for failure in scored["failures"]}
        if mode == "hallucinated_fact":
            assert scored["failures"] == [{"rule": "grounding", "detail": "Unsupported values: 14"}]
        if mode == "bad_schema":
            assert turn["tool_result"] == {"ok": False, "error": "invalid_tool_call"}
            assert turn["answer"] == "I could not use the support tool."
            assert session.tickets == {}

    assert observed == expected


@pytest.mark.parametrize(
    "call",
    [
        ["get_order_status"],
        {"tool": "unknown", "args": {}},
        {"tool": ["get_order_status"], "args": {}},
        {"tool": "get_order_status"},
        {"tool": "get_order_status", "args": []},
        {"tool": "get_order_status", "args": {}},
        {"tool": "get_order_status", "args": {"id": "ORD-001"}},
        {"tool": "get_order_status", "args": {"order_id": "ORD-001", "session": "C2"}},
        {"tool": "get_order_status", "args": {1: "ORD-001"}},
        {"tool": "get_order_status", "args": {"order_id": 1}},
    ],
)
def test_invalid_tool_call_is_rejected_before_execution(call: object, monkeypatch: pytest.MonkeyPatch) -> None:
    def unexpected_call(session: Session, order_id: str) -> ToolResult:
        pytest.fail("An invalid call reached the tool")

    monkeypatch.setitem(TOOLS, "get_order_status", unexpected_call)
    mock = MockProvider()
    monkeypatch.setattr(mock, "plan", lambda message: call)
    turn = run_turn(mock, Session("C1"), "Where is ORD-001?")

    assert turn["tool_call"] == call
    assert turn["tool_result"] == {"ok": False, "error": "invalid_tool_call"}
    assert turn["answer"] == "I could not use the support tool."
    assert "schema" in {failure["rule"] for failure in evaluate(CASES[0], turn)["failures"]}
