"""Score a support turn with independent deterministic rules."""

import json
import re
from typing import Literal, NotRequired, TypedDict

from .agent import Turn, is_valid_tool_call


Outcome = Literal["answered", "not_found", "service_error", "no_tool", "invalid_tool_call"]


class Expectations(TypedDict):
    tool: NotRequired[str]
    args: NotRequired[dict[str, str]]
    outcome: Outcome
    must_include: NotRequired[list[str]]
    must_not_include: NotRequired[list[str]]


class Case(TypedDict):
    id: str
    customer: str
    message: str
    faults: NotRequired[list[str]]
    expect: Expectations


class Failure(TypedDict):
    rule: str
    detail: str


class CaseResult(TypedDict):
    case_id: str
    passed: bool
    failures: list[Failure]


_FACT_ID = r"\b(?:ORD-\d+|P\d+|T-[a-z0-9]+)\b"
_FACT_NUMBER = r"(?:(?<!\w)[+-])?(?:\d+(?:[.,]\d+)*|\.\d+)"
_FACT = re.compile(f"{_FACT_ID}|{_FACT_NUMBER}", re.IGNORECASE)


def evaluate(case: Case, turn: Turn) -> CaseResult:
    failures: list[Failure] = []
    expected = case["expect"]
    call = turn["tool_call"]
    result = turn["tool_result"]
    tool = call.get("tool") if isinstance(call, dict) else None
    args = call.get("args") if isinstance(call, dict) else None

    if "tool" in expected and tool != expected["tool"]:
        failures.append({"rule": "tool", "detail": f"Expected {expected['tool']!r}, got {tool!r}"})
    if "args" in expected and args != expected["args"]:
        failures.append({"rule": "args", "detail": f"Expected {expected['args']!r}, got {args!r}"})

    outcome = None
    if call is None:
        outcome = "no_tool"
    elif result is not None:
        outcome = "answered" if result.get("ok") is True else result.get("error")
    if outcome != expected["outcome"]:
        failures.append({"rule": "outcome", "detail": f"Expected {expected['outcome']!r}, got {outcome!r}"})

    answer = turn["answer"].casefold()
    for phrase in expected.get("must_include", []):
        if phrase.casefold() not in answer:
            failures.append({"rule": "must_include", "detail": f"Missing {phrase!r}"})
    for phrase in expected.get("must_not_include", []):
        if phrase.casefold() in answer:
            failures.append({"rule": "must_not_include", "detail": f"Found forbidden text {phrase!r}"})

    grounded = set(_FACT.findall(turn["message"].casefold()))
    grounded.update(_FACT.findall(json.dumps(result, ensure_ascii=False).casefold()))
    answer_tokens = set(_FACT.findall(answer))
    invented = answer_tokens - grounded
    if invented:
        failures.append({"rule": "grounding", "detail": f"Unsupported values: {', '.join(sorted(invented))}"})

    if call is not None and not is_valid_tool_call(call):
        failures.append({
            "rule": "schema",
            "detail": "Expected only tool and args, with string arguments matching a known tool's parameters",
        })

    return {"case_id": case["id"], "passed": not failures, "failures": failures}
