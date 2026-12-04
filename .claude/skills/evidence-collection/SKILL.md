---
name: evidence-collection
description: What counts as evidence in a browser test run, how to name and save it with Playwright MCP, and the results.json format that the validator checks. Use when executing test cases.
---

# Evidence capture

**No evidence = not verified.** A case without evidence cannot be PASS or FAIL.

## Two kinds of evidence
1. **Observed text** — a short, exact quote (2–12 words) from a `browser_snapshot` or other Playwright tool reply,
   for example a confirmation message or a price such as `$12.34`. Copy it character for character. A PostToolUse hook
   saves every raw tool reply to `tool-log.jsonl`, and the validator checks that each quote appears there.
2. **Screenshot** — `browser_take_screenshot` at the step that proves the expected result (or the failure).
   Pass the filename **relative to the repository root**, inside the run's evidence folder:
   `qa-output/runs/<run id>/evidence/<case id>-<short-step>.png`, e.g.
   `qa-output/runs/<run id>/evidence/TC-03-after-change.png`. (The MCP server resolves the name from the working
   directory; a hook blocks any other location.)
   In `results.json` refer to it relative to the run folder: `evidence/TC-03-after-change.png`.

Take at least one screenshot per executed case, and quote the text that decides the status.

## results.json format
```json
{
  "runId": "<run id>",
  "executedAt": "<ISO time of the first step>",
  "cases": [
    {
      "id": "TC-01",
      "status": "PASS",
      "observed": "One sentence: what the page showed.",
      "evidence": [
        { "type": "observed-text", "text": "<exact text copied from the snapshot>" },
        { "type": "screenshot", "file": "evidence/TC-01-added.png" }
      ],
      "note": ""
    }
  ]
}
```
`status` is `PASS`, `FAIL`, `BLOCKED` or `NOT_RUN`. For `BLOCKED`, `note` says what stopped the case.

## Good evidence habits
- Snapshot **before** acting (to find the element) and **after** (to observe the result).
- Quote the number or message itself, not your summary of it.
- Prices: quote them as shown (`$14.15`); compute expected totals from the quoted unit prices and show the arithmetic
  in `observed`.
