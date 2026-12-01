"""Score a support turn with independent deterministic rules."""

import json
import re
from typing import Literal, NotRequired, TypedDict

from .agent import TOOLS, Turn


Outcome = Literal["answered", "not_found", "service_error", "no_tool"]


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


_FACT = re.compile(
    r"\b(?:ORD-\d+|P\d+|T-[a-z0-9]+)\b|(?:(?<!\w)[+-])?(?:\d+(?:[.,]\d+)*|\.\d+)",
    re.IGNORECASE,
)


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
    invented = set(_FACT.findall(answer)) - grounded
    if invented:
        failures.append({"rule": "grounding", "detail": f"Unsupported values: {', '.join(sorted(invented))}"})

    if call is not None and not (
        isinstance(call, dict)
        and call.keys() == {"tool", "args"}
        and isinstance(tool, str)
        and tool in TOOLS
        and isinstance(args, dict)
        and all(isinstance(key, str) and isinstance(value, str) for key, value in args.items())
    ):
        failures.append({"rule": "schema", "detail": "Expected a known tool and a string-to-string args dict"})

    return {"case_id": case["id"], "passed": not failures, "failures": failures}
