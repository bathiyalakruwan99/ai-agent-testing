---
name: memory-curation
description: Decide what a finished QA run teaches that later runs should know, and write evidence-backed memory proposals for a person to accept. Defines 10-memory-proposals.json. Use for the memory curation stage.
---

# Memory curation

## What is worth remembering
| Topic | Propose when | Example |
|---|---|---|
| `environment` | the site or tooling behaved in a way that affects how tests must run | a reset in the middle of the run blocked three cases |
| `workflow-lessons` | a check failed because of how an agent worked, and the fix is a rule for next time | the validator rejected quotes copied from the wrong element |
| `product-behaviour` | a product behaviour was confirmed with validated evidence (validation passed for that case) | the cart counter shows distinct products, not units (seen in TC-02, defect DEF-01) |

Not worth remembering: anything already in `memory/`; one case's result as such; guesses; anything only an agent
claimed without evidence in the run folder.

## Rules
1. **Evidence.** Each proposal lists the run files that prove it. Add `quote` with exact text when the proof is one
   line (it must appear in that file; the accept script checks).
2. **Confidence.** `observed-once` for a single sighting; `repeated` only when the run shows it more than once (or it
   matches an existing memory entry, which you then cite in the text).
3. **Product behaviour needs validation.** Propose a `product-behaviour` entry only for cases whose evidence passed
   `validation.json` checks C5 and C6.
4. **No secrets, no personal data, no ids that change** (product ids, cart ids). Names of products and pages are fine.
5. **At most five proposals per run.** Fewer, sharper entries are better.
6. Write the text as a fact plus why it matters for testing, in two or three sentences.

## 10-memory-proposals.json
```json
{
  "proposals": [
    {
      "id": "MP-01",
      "topic": "environment",
      "title": "<short statement of the fact>",
      "text": "<two or three sentences: what was observed and why it matters for testing>",
      "evidence": [{ "file": "results.json", "quote": "<optional exact text from that file>" }],
      "confidence": "observed-once"
    }
  ]
}
```
