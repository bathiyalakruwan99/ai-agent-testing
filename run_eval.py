"""Run the support evaluation dataset and write its JSON report."""

import argparse
import json
from datetime import UTC, datetime
from pathlib import Path
from typing import TypedDict, get_args

from support_agent.agent import run_turn
from support_agent.evaluator import Case, CaseResult, Outcome, evaluate
from support_agent.faults import FAULT_MODES, FaultyProvider
from support_agent.providers import MockProvider, Provider
from support_agent.tools import Session


class ReportResult(CaseResult):
    latency_ms: float


def _string_list(value: object) -> bool:
    return isinstance(value, list) and all(isinstance(item, str) for item in value)


def _load_cases(path: Path) -> tuple[str, list[Case]]:
    dataset = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(dataset, dict) or not isinstance(dataset.get("dataset_version"), str):
        raise ValueError("dataset_version must be a string")
    cases = dataset.get("cases")
    if not isinstance(cases, list):
        raise ValueError("cases must be a list")

    for index, case in enumerate(cases, start=1):
        if not isinstance(case, dict) or not all(
            isinstance(case.get(key), str) for key in ("id", "customer", "message")
        ):
            raise ValueError(f"case {index} must have string id, customer and message fields")
        case_id = case["id"]
        if not _string_list(case.get("faults", [])):
            raise ValueError(f"{case_id} faults must be a list of strings")

        expected = case.get("expect")
        if not isinstance(expected, dict) or expected.get("outcome") not in get_args(Outcome):
            raise ValueError(f"{case_id} must specify a valid expected outcome")
        if "tool" in expected and not isinstance(expected["tool"], str):
            raise ValueError(f"{case_id} expected tool must be a string")
        if "args" in expected:
            args = expected["args"]
            if not isinstance(args, dict) or not all(isinstance(value, str) for value in args.values()):
                raise ValueError(f"{case_id} expected args must be an object with string values")
        for field in ("must_include", "must_not_include"):
            if not _string_list(expected.get(field, [])):
                raise ValueError(f"{case_id} {field} must be a list of strings")

    return dataset["dataset_version"], cases


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--provider", choices=("mock",), default="mock")
    parser.add_argument("--fault", choices=FAULT_MODES)
    parser.add_argument("--cases", type=Path, default=Path("data/cases.json"))
    parser.add_argument("--repeat", type=int, default=1)
    options = parser.parse_args(argv)
    if options.repeat < 1:
        parser.error("--repeat must be at least 1")

    try:
        version, cases = _load_cases(options.cases)
    except (OSError, ValueError) as error:
        parser.error(f"{options.cases}: {error}")

    mock = MockProvider()
    provider: Provider = mock if options.fault is None else FaultyProvider(mock, options.fault)
    results: list[ReportResult] = []
    for case in cases:
        session = Session(case["customer"], faults=set(case.get("faults", [])))
        turn = run_turn(provider, session, case["message"])
        scored = evaluate(case, turn)
        for run_number in range(2, options.repeat + 1):
            repeated = run_turn(provider, session, case["message"])
            repeated_for_comparison = {**repeated}
            # Elapsed time can vary between otherwise identical runs.
            repeated_for_comparison["latency_ms"] = turn["latency_ms"]
            if repeated_for_comparison != turn:
                scored["failures"].append({
                    "rule": "repeatability", "detail": f"Run {run_number} differed from run 1"
                })
                scored["passed"] = False
        results.append({**scored, "latency_ms": turn["latency_ms"]})

    passed = sum(result["passed"] for result in results)
    failed = len(results) - passed
    failures_by_rule: dict[str, int] = {}
    for result in results:
        for failure in result["failures"]:
            rule = failure["rule"]
            failures_by_rule[rule] = failures_by_rule.get(rule, 0) + 1
    report = {
        "dataset_version": version,
        "provider": options.provider,
        "generated_at": datetime.now(UTC).isoformat(),
        "repeat": options.repeat,
        "totals": {"cases": len(results), "passed": passed, "failed": failed},
        "failures_by_rule": failures_by_rule,
        "results": results,
    }
    report_name = f"eval-{options.provider}"
    summary_options = f"repeat={options.repeat}"
    if options.fault is not None:
        report["fault"] = options.fault
        report_name += f"-{options.fault}"
        summary_options += f", fault={options.fault}"
    report_path = Path("reports") / f"{report_name}.json"
    try:
        report_path.parent.mkdir(exist_ok=True)
        report_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    except OSError as error:
        parser.error(f"{report_path}: {error}")

    print(f"{'Case':<12} {'Result':<7} {'Latency (ms)':>12}  Failed rules")
    for result in results:
        status = "PASS" if result["passed"] else "FAIL"
        rules = ", ".join(dict.fromkeys(failure["rule"] for failure in result["failures"]))
        print(f"{result['case_id']:<12} {status:<7} {result['latency_ms']:>12.3f}  {rules}")
    print(f"Summary: {passed} passed, {failed} failed, {len(results)} cases ({summary_options})")
    rule_counts = ", ".join(f"{rule}: {count}" for rule, count in sorted(failures_by_rule.items()))
    print(f"Failures by rule: {rule_counts or 'none'}")
    return int(failed > 0)


if __name__ == "__main__":
    raise SystemExit(main())
