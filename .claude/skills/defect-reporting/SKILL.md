---
name: defect-reporting
description: Triage rules (product / test / environment), severity scale, and the defects.json and readable defect-report formats. Use when analysing failed or blocked test cases.
---

# Defect reporting

## Triage — exactly one cause per failure
| Cause | Meaning | Typical evidence |
|---|---|---|
| `product` | The application did something the story says it must not (or failed to do what it must) | the observed value contradicts the expected result, quoted from the tool log |
| `test` | The test case or its execution was wrong (wrong expectation, wrong element, step skipped) | the story does not actually require what the case expected; the snapshot shows a different element |
| `environment` | The demo site or the tooling failed (error page, hourly data reset, timeout) | HTTP 5xx, empty data mid-run, a tool error |

Never weaken an expected result to make a case pass. If the case expected the wrong thing, classify it `test` and
say what the right expectation is.

## Severity
- `high` — a stated limit or core function is broken (money, quantity limits, data loss).
- `medium` — a requirement is not met but there is a workaround.
- `low` — cosmetic, or affects few users.
Accessibility failures that block screen-reader users from a core action are at least `medium`.

## defects.json format
```json
{
  "defects": [
    {
      "id": "DEF-01",
      "title": "Short, specific: what is wrong, where",
      "case": "TC-02",
      "acceptanceCriterion": "AC-02",
      "classification": "product",
      "severity": "medium",
      "timesSeen": 1,
      "steps": ["…the steps that reproduce it…"],
      "expected": "What the PRD requires.",
      "actual": "What the browser showed (quote).",
      "evidence": [
        { "type": "observed-text", "text": "exact quote from the tool log" },
        { "type": "screenshot", "file": "evidence/TC-02-cart.png" }
      ]
    }
  ]
}
```

## Readable report (06-defects.md)
For each defect: title, severity, classification, steps to reproduce, expected vs actual, evidence list,
"seen N time(s) in this run". Then a section **Blocked cases** with one triage line per BLOCKED case.
