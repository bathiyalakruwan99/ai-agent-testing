# Model delegation

Different steps need different kinds of work. Matching the worker to the step keeps cost down without lowering
quality where judgement matters.

## Inside this repository (what the recorded run used)
| Stage | Worker | Why |
|---|---|---|
| Orchestration (`qa-workflow` skill) | main Claude Code session | coordinates, checks handoffs, stops at the gate |
| 1 Requirement analysis | subagent on `sonnet` | judgement: ambiguities, testability |
| 2 Test design | subagent on `sonnet` | judgement: techniques, boundaries |
| 3 Approval | **a person** | accountability: what may run against a live system |
| 4 Execution | subagent on `sonnet` with Playwright MCP | judgement while driving a real browser |
| 5 Defect analysis | subagent on `sonnet` | judgement: product vs test vs environment |
| 6 Report | subagent on `haiku` | formatting only; all decisions are already in the JSON files |
| 7 Validation | `node scripts/validate-run.mjs` | deterministic; no model; same answer every time |

The model per subagent is set by the `model:` line in its front matter. The run's transcripts record which model
actually answered each step; the example run's `session-summary.json` lists them.

## The general pattern (beyond Claude)
The same idea extends to other assistants. A lead model plans and judges, and other workers take narrow jobs:

| Kind of work | Typical worker |
|---|---|
| Planning, triage, final acceptance | lead model (here: Claude) |
| Writing or reviewing code | a coding assistant (e.g. a Codex-style CLI), with a different model reviewing than writing |
| Research and long documents | a long-context model (e.g. Gemini) |
| Routine, low-risk work (summaries, boilerplate) | a cheaper model (e.g. an open-weights model through an API router) |
| Fixed, repeatable steps | a plain script: no model at all |

Rules that make this safe:
1. **Brief through files.** Give a worker the file paths and a short task statement, never chat history or secrets.
2. **A worker's output is a claim.** The lead re-runs the check (tests, validator) before accepting it.
3. **Reviewer ≠ author.** Code written by one model is reviewed by another, or by a person.
4. **Judgement stays with the lead and the human.** Triage, approval and release decisions are not delegated to
   the cheapest worker.

This repository only demonstrates the Claude-side delegation (subagents on different models, plus a script).
Wiring in external assistants is environment-specific and is left out on purpose.
