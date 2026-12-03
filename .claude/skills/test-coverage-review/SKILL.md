---
name: test-coverage-review
description: Independently review a test design against the PRD and the extracted requirements - missing coverage, duplicates, unsupported expectations, untestable steps and requirements not found in the PRD. Defines the 03-coverage-review.json format. Use for the coverage review stage.
---

# Test coverage review

You review someone else's work. You did not write the requirements or the cases, and you **do not change them**.
Your findings go to the person who approves execution.

## What to check
| Finding type | Look for |
|---|---|
| `missing-coverage` | a PRD functional requirement or an AC with no case, a limit tested on one side only, or a `differs` / `missing` developer handover gap that no case targets |
| `duplicate` | two cases with the same steps checking the same thing |
| `unsupported-expectation` | an `expected` result the PRD does not require (stronger, weaker, or invented), including one taken from the developer handover instead of the PRD |
| `hallucinated-requirement` | a requirement or AC whose quote is not in the PRD, or that adds rules the PRD doesn't state |
| `untestable` | a step that can't be done on the public pages, or an expected result that can't be observed |
| `other` | anything else that would make the results misleading |

Severity: `high` = results would be wrong or a requirement untested; `medium` = weaker evidence; `low` = wording.

## Verdict
`ready` if there are no `high` findings, otherwise `needs-changes`. The person decides anyway.

## 03-coverage-review.json
```json
{
  "verdict": "ready",
  "findings": [
    { "id": "RV-01", "type": "missing-coverage", "severity": "medium", "cases": [], "requirements": ["REQ-03"], "detail": "<one or two sentences, citing PRD section or case id>" }
  ],
  "coverage": [ { "prdRef": "FR-1", "requirements": ["REQ-01"], "cases": ["TC-01"] } ]
}
```

## 03-coverage-review.md sections
`## Verdict` · `## Findings` (table) · `## Coverage matrix` (`PRD section | requirements | cases`)
