---
name: defect-reporting
description: Triage rules (product / test / environment / data), severity scale, and the defects.json and readable defect-report formats. Use when analysing failed or blocked test cases.
---

# Defect reporting

## Triage — exactly one cause per failure
| Cause | Meaning | Typical evidence |
|---|---|---|
| `product` | The application did something the story says it must not (or failed to do what it must) | the observed value contradicts the expected result, quoted from the tool log |
| `test` | The test case or its execution was wrong (wrong expectation, wrong element, step skipped) | the story does not actually require what the case expected; the snapshot shows a different element |
| `environment` | The demo site or the tooling failed (error page, timeout, site unreachable) | HTTP 5xx, a tool error, a timeout |
| `data` | The application behaved correctly, but the test data was not what the case assumed (product renamed or gone after the hourly reset, out of stock, cart already holding items from an earlier step) | the snapshot shows different data than the preconditions; the run time is near hh:00 UTC |

`environment` vs `data`: the site failing is `environment`; the site working on data the case did not expect is
`data`. A `data` failure is fixed by the test's setup, not by the product team.

Never weaken an expected result to make a case pass. If the case expected the wrong thing, classify it `test` and
say what the right expectation is.

## Severity
- `high` — a stated limit or core function is broken (money, quantity limits, data loss).
- `medium` — a requirement is not met but there is a workaround.
- `low` — cosmetic, or affects few users.
Accessibility failures that block screen-reader users from a core action are at least `medium`.

## Manual vs automated disagreement
`automation-results.json` holds the automated run of the same approved cases. If a case passed by hand but failed
automated (or the reverse), find out why from the evidence: a weak manual check, a wrong locator, data changed
between the runs, a real intermittent fault. Add `"automationNote": "<one line with the evidence>"` to that case's
defect entry (create a `test` or `data` entry if there is no product defect). Without a note the validator fails C11.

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
