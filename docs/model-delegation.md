# Model delegation

Different steps need different kinds of work. Matching the worker to the step keeps cost down without lowering
quality where judgement matters. This page separates three things on purpose: what the workflow is **designed** to
use, what was **actually used to build** this repository, and what a **recorded run** used. Only the last one is
evidence about the workflow itself.

## 1. Inside the workflow (design, set in `config/workflow.json` and each agent's `model:` line)
| Stage | Worker | Why |
|---|---|---|
| Orchestration (`qa-workflow` skill) | main Claude Code session | coordinates, checks handoffs, stops at the gate |
| 1 Requirement analysis (+ developer handover gaps) | subagent on `sonnet` | judgement: ambiguities, testability, where the build may differ |
| 2 Test design | subagent on `sonnet` | judgement: techniques, boundaries |
| 3 Coverage review | subagent on `opus` | independent: a different model from the authors |
| 4 Approval | **a person** (`npm run approve`) | accountability: what may run against a live system |
| 5 Smoke testing | subagent on `sonnet` with Playwright MCP | judgement while driving a real browser |
| 5b Automation | subagent on `sonnet` writes one Playwright spec; `npm run automation` runs it | repeatable check that does not depend on the agent's own report |
| 6 Defect analysis | subagent on `sonnet` | judgement: product / test / environment / data |
| 7 Report | subagent on `haiku` | formatting only; all decisions are already in the JSON files |
| 8 Validation | `npm run validate` | deterministic; no model; same answer every time |
| 9 Agent evaluation | `npm run evaluate` (script) + subagent on `opus` | scripted scores first; the model may only add labelled notes |

The run's transcripts record which model actually answered each step.

## 2. How this repository was built (development, not part of a run)
The owner works with several assistants through a private task router (not published: it holds account settings).
For this repository:

| Work | Worker | How it was checked |
|---|---|---|
| Design of agents, skills, hooks, checks; triage; final review | Claude (Claude Code) | owner review |
| Script and test code (for example the handover check C9, the `data` failure class, the automation runner) | Codex CLI, in an isolated git worktree, returning a patch | Claude read every patch and re-ran `npm test` before applying it |
| The fictional developer handover draft (`handover/`) | Gemini CLI | Claude checked it against the brief: 8 items, exactly 5 planted gaps |
| Routine drafts and summaries | an open-weights model through an API router | fact-checked by script or by Claude |

Rules that made this safe:
1. **Brief through files.** A worker gets file paths and a short task statement, never chat history or secrets.
2. **A worker's output is a claim.** The lead re-runs the check (tests, validator) before accepting it.
3. **Reviewer ≠ author.** Code written by one model is reviewed by another, or by a person.
4. **Judgement stays with the lead and the human.** Triage, approval and release decisions are not delegated.

## 3. In a recorded run (evidence)
| Worker | Status |
|---|---|
| Claude models (per stage, section 1) | used in the recorded run 2026-12-03T1639: Sonnet, Opus and Haiku, as listed in its transcripts |
| Codex CLI / Gemini (Antigravity CLI `agy`) as cross-reviewers (`npm run cross-review`) | **used** on the recorded run 2026-12-03T1639 (both OK; see `examples/.../cross-review/`); first checked on a synthetic run the same day |

This table is updated from the recorded run's files only. Anything not run says so.

## 4. Cross-model review (`npm run cross-review`)
After execution, the approved cases and the generated Playwright spec go to other assistants' command-line tools,
read-only, with the instruction to treat them as data and answer in JSON only. Each reply is validated (approved case
ids, known finding types and severities) and compared with the Claude reviewer's findings by **case overlap**: cases
flagged by both, only by the cross reviewer, or only by Claude. Overlap means both looked hard at the same case; it
does not mean they found the same problem (read the findings for that). Cross-review runs only after execution
(`results.json` must exist) and sends the approved cases with their steps, preconditions and acceptance-criterion
text, plus the generated spec. A tool that is missing, fails or answers badly is recorded as `NOT_RUN` or
`INVALID_REPLY` with the reason, never as a result.

| Reviewer | Command | Notes |
|---|---|---|
| `codex` | `codex exec --sandbox read-only` (prompt on stdin) | set `QA_CODEX_MODEL` if the CLI's configured default model is not available on your account |
| `gemini` | `agy --sandbox --output-format json -p <prompt>` | Google retired the plain Gemini CLI for individual accounts (it now answers `UNSUPPORTED_CLIENT`); the Antigravity CLI is the supported route. Optional `QA_GEMINI_MODEL` |

Both use the reviewer's own login on the machine; the script passes no keys.
