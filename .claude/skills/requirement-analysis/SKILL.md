---
name: requirement-analysis
description: Extract traceable requirements and acceptance criteria from a PRD, list clarification questions with testing assumptions, and group the work into risk-rated test areas. Defines the 01-requirements.json format. Use for the requirement analysis stage.
---

# Requirement analysis

## Rules
1. **Trace everything.** Every requirement cites `prdRef`: the id written in bold at the start of the PRD item it
   comes from (`FR-3`, `NFR-1`). Never a section number or heading. It also cites a `quote`: one sentence copied
   **character for character** from that item. The validator checks both.
2. **Don't invent.** If the PRD does not say it, it is not a requirement. Put it in `clarifications` instead.
3. **Acceptance criteria are observable.** Each AC is one checkable statement derived from the quoted text. Split a
   requirement into several ACs when it contains several checks (e.g. line total *and* cart total).
4. **Testability.** Mark each AC `yes` (observable as written), `partly` (needs an assumption) or `no`.
5. **Clarifications.** For every gap or ambiguity: the question for the product owner, and the `assumption` used
   for testing until it is answered. Open points listed in the PRD (`OP-n`) always become clarifications, never
   requirements.
6. **Test areas.** Group requirements into 3–6 high-level areas, each with a risk (`high` / `medium` / `low`) and
   one-line reason.
7. Cover every functional requirement (`FR-n`) in the PRD. Non-functional notes become requirements only if they
   can be observed on the page.
8. **Developer handover (when `run.json` has `handover`).** The PRD says what must happen; the handover says what the
   developer built. Compare them item by item and record each gap in `handoverGaps`:
   - `differs`: a handover item (`DH-n`) says something other than a PRD item. Cite both ids and copy one sentence
     of the handover item character for character as `quote`.
   - `extra`: the handover decides something the PRD does not say or leaves open (an `OP-n`). Cite both ids and a
     quote; also add a clarification question.
   - `missing`: a PRD item the handover does not address at all. `handoverRef` and `quote` are `null`.
   The handover is a claim, not evidence: never turn it into a requirement and never weaken an AC because the
   developer built it differently. Gaps are exactly where testing should look hardest. Items that agree are not gaps.

## 01-requirements.json
```json
{
  "prd": "prd/<file>.md",
  "requirements": [
    {
      "id": "REQ-01",
      "prdRef": "FR-1",
      "quote": "<one sentence copied exactly from the PRD>",
      "acceptanceCriteria": [
        { "id": "AC-01", "text": "<observable statement>", "testable": "yes" }
      ]
    }
  ],
  "clarifications": [
    { "id": "Q-01", "about": "FR-3", "question": "<question for the product owner>", "assumption": "<what testing assumes meanwhile>" }
  ],
  "testAreas": [
    { "id": "TA-01", "name": "<area>", "requirements": ["REQ-01"], "risk": "high", "reason": "<one line>" }
  ],
  "handoverGaps": [
    { "id": "HG-01", "kind": "differs", "prdRef": "FR-1", "handoverRef": "DH-1", "quote": "<one sentence copied exactly from the handover item>", "note": "<what differs, in one line>" },
    { "id": "HG-02", "kind": "missing", "prdRef": "FR-6", "handoverRef": null, "quote": null, "note": "<what the handover does not cover>" }
  ]
}
```
AC ids are unique across the whole file (`AC-01`, `AC-02`, … in order). Omit `handoverGaps` when the run has no
handover. The validator (C9) checks every id and quote against the PRD and the handover file.

## 01-requirement-analysis.md sections
`## Summary` · `## Requirements and acceptance criteria` (table) · `## Clarification questions` (table) ·
`## Test areas` (table) · `## Developer handover gaps` (table `HG id | kind | PRD | handover | note`, or the line
"No developer handover for this run.") · `## Risks`
