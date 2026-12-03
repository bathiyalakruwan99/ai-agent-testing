---
name: test-case-generation
description: Turn traceable acceptance criteria into a small, risk-based set of detailed manual test scenarios using standard techniques. Defines the test-cases.json format. Use for the test design stage.
---

# Test case generation

## Techniques: pick the ones that fit each acceptance criterion
| Technique | Use it for | Example |
|---|---|---|
| `positive` | the normal use the requirement describes | add one unit and read the message |
| `boundary` | numeric limits | for 1–99 test 1, 99, and the first values outside (0, 100) |
| `negative` | input or sequences that must be refused | quantity 0 |
| `state` | results after a sequence of actions | add twice, then read the total |
| `accessibility` | names, roles, keyboard | read the accessibility snapshot |

## Rules
- Every AC id in `01-requirements.json` is covered by at least one case. Reference only ids that exist there.
- One story: **6–10 cases** in total; at most three per AC. Fewer, sharper cases are better than overlapping ones.
  Don't write two cases that do the same steps to check the same thing.
- Steps are actions on the public pages (navigate, click, type, read). No API calls, no accounts, no product ids:
  name products by their visible name.
- `expected` states what the requirement requires, not what you think the application does. Where an AC relies on an
  assumption from a clarification, cite it: `(assumes Q-02)`.
- Priority: `high` = core behaviour or a limit; `medium` = a variant; `low` = cosmetic.
- **Developer handover gaps.** Every gap of kind `differs` or `missing` in `01-requirements.json` is targeted by at
  least one case, listed in that case's `handoverGaps`. The expected result still comes from the PRD, never from the
  handover: the case shows whether the build follows the PRD or the developer's note. These count toward the 6–10
  limit, so prefer one case that checks the AC and the gap together.

## test-cases.json
```json
{
  "prd": "prd/<file>.md",
  "cases": [
    {
      "id": "TC-01",
      "title": "<short and specific>",
      "requirements": ["REQ-01"],
      "acceptanceCriteria": ["AC-01"],
      "handoverGaps": ["HG-01"],
      "testArea": "TA-01",
      "technique": "positive",
      "priority": "high",
      "preconditions": "<starting state>",
      "steps": ["<step>", "<step>"],
      "expected": "<observable expected result>"
    }
  ]
}
```

## 02-test-cases.md sections
`## Test cases` (one table row per case) · `## Coverage` (table `AC id | cases`)
