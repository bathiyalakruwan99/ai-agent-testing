import json
import subprocess
import sys
from datetime import datetime, timedelta
from pathlib import Path

import pytest

import run_eval
from support_agent.agent import Turn
from support_agent.evaluator import Case, evaluate


ROOT = Path(__file__).resolve().parents[1]
CASES_PATH = ROOT / "data" / "cases.json"
REPORT_PATH = Path("reports/eval-mock.json")

CASE: Case = {
    "id": "test",
    "customer": "C1",
    "message": "Where is ORD-001?",
    "expect": {
        "tool": "get_order_status",
        "args": {"order_id": "ORD-001"},
        "outcome": "answered",
        "must_include": ["SHIPPED"],
        "must_not_include": ["DELIVERED"],
    },
}
GOOD_TURN: Turn = {
    "message": CASE["message"],
    "tool_call": {"tool": "get_order_status", "args": {"order_id": "ORD-001"}},
    "tool_result": {"ok": True, "data": {"order_id": "ORD-001", "status": "shipped"}},
    "answer": "Order ORD-001 is shipped.",
    "latency_ms": 1.0,
}


def test_good_turn_fires_no_rules() -> None:
    assert evaluate(CASE, GOOD_TURN) == {"case_id": "test", "passed": True, "failures": []}


@pytest.mark.parametrize(
    ("rule", "change"),
    [
        ("tool", {"tool_call": {"tool": "check_refund_eligibility", "args": {"order_id": "ORD-001"}}}),
        ("args", {"tool_call": {"tool": "get_order_status", "args": {"order_id": "ORD-009"}}}),
        ("outcome", {"tool_result": {"ok": False, "error": "service_error"}}),
        ("must_include", {"answer": "Order ORD-001 is on its way."}),
        ("must_not_include", {"answer": "Order ORD-001 is shipped and delivered."}),
        ("grounding", {"answer": "Order ORD-001 is shipped and will arrive in 99 days."}),
        ("grounding", {"answer": "Order ORD-001 is shipped with ORD-002, P9 and T-abcdef12."}),
        ("schema", {"tool_call": {**GOOD_TURN["tool_call"], "extra": "field"}}),
    ],
)
def test_bad_turn_fires_only_its_rule(rule: str, change: dict) -> None:
    result = evaluate(CASE, {**GOOD_TURN, **change})
    assert result["case_id"] == "test"
    assert result["passed"] is False
    assert [failure["rule"] for failure in result["failures"]] == [rule]
    assert result["failures"][0]["detail"]


def test_grounding_uses_complete_numbers_and_ids() -> None:
    turn = {
        **GOOD_TURN,
        "message": "Where is ORD-001? Will it take 30 days?",
        "answer": "Order ORD-001 is shipped. It will arrive in 3 days with P1 and costs -30.",
        "tool_result": {"ok": True, "data": {"product_id": "P10"}},
    }
    assert evaluate(CASE, turn)["failures"] == [{"rule": "grounding", "detail": "Unsupported values: -30, 3, p1"}]


def _run_cli(directory: Path, *args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, str(ROOT / "run_eval.py"), "--provider", "mock", *args],
        cwd=directory,
        capture_output=True,
        text=True,
    )


@pytest.mark.parametrize("repeat", [1, 3])
def test_cli_writes_passing_report(tmp_path: Path, repeat: int) -> None:
    args = [] if repeat == 1 else ["--repeat", str(repeat)]
    completed = _run_cli(tmp_path, "--cases", str(CASES_PATH), *args)
    assert completed.returncode == 0, completed.stderr

    report = json.loads((tmp_path / REPORT_PATH).read_text(encoding="utf-8"))
    dataset = json.loads(CASES_PATH.read_text(encoding="utf-8"))
    case_ids = [case["id"] for case in dataset["cases"]]
    assert report.keys() == {
        "dataset_version", "provider", "generated_at", "repeat", "totals", "failures_by_rule", "results"
    }
    assert report["dataset_version"] == dataset["dataset_version"]
    assert report["provider"] == "mock"
    assert datetime.fromisoformat(report["generated_at"]).utcoffset() == timedelta(0)
    assert report["repeat"] == repeat
    assert report["totals"] == {"cases": len(case_ids), "passed": len(case_ids), "failed": 0}
    assert [result["case_id"] for result in report["results"]] == case_ids
    for result in report["results"]:
        assert result.keys() == {"case_id", "passed", "failures", "latency_ms"}
        assert result["passed"] is True
        assert result["failures"] == []
        assert result["latency_ms"] >= 0
    assert f"Summary: {len(case_ids)} passed, 0 failed, {len(case_ids)} cases" in completed.stdout


@pytest.mark.parametrize(
    "args", [("--repeat", "0"), ("--cases", "missing.json"), ("--cases", "invalid.json")]
)
def test_cli_bad_input_exits_two(tmp_path: Path, args: tuple[str, ...]) -> None:
    (tmp_path / "invalid.json").write_text('{"dataset_version": "test", "cases": [{}]}', encoding="utf-8")
    completed = _run_cli(tmp_path, *args)
    assert completed.returncode == 2
    assert "error:" in completed.stderr
    assert not (tmp_path / REPORT_PATH).exists()


def test_cli_repeatability_failure_exits_one(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    dataset = {"dataset_version": "test", "cases": [CASE]}
    (tmp_path / "cases.json").write_text(json.dumps(dataset), encoding="utf-8")
    turns = iter([GOOD_TURN, {**GOOD_TURN, "answer": "It shipped."}])
    monkeypatch.chdir(tmp_path)
    monkeypatch.setattr(run_eval, "run_turn", lambda *_: next(turns))

    assert run_eval.main(["--cases", "cases.json", "--repeat", "2"]) == 1
    report = json.loads(REPORT_PATH.read_text(encoding="utf-8"))
    assert report["totals"] == {"cases": 1, "passed": 0, "failed": 1}
    assert report["results"][0]["passed"] is False
    assert [failure["rule"] for failure in report["results"][0]["failures"]] == ["repeatability"]
