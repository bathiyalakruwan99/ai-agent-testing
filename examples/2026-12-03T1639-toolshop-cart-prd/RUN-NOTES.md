# Run 2026-12-03T1639 — what happened, in order

First approved end-to-end run of the workflow. Repository commit at the start: `7aa61bb`. System under test: the public
Toolshop demo. Inputs: `prd/toolshop-cart-prd.md` and the developer handover `handover/toolshop-cart-prd.md`.
One run is one sample.

## Timeline (UTC)
| Time | Step | Who |
|---|---|---|
| 16:39 | `npm run new-run`, plan phase (3.1 min; Sonnet for analysis and design, Opus for the review) | Claude Code, headless |
| 16:43 | Approval of TC-01..TC-07; **TC-08 excluded** because the reviewer's high finding RV-01 showed it could not fail | the owner (`APPROVAL.json`) |
| 17:06 | Execute phase (6.3 min; Sonnet, Haiku for the report, Opus for the evaluation). Started after the 17:00 data reset on purpose | Claude Code, headless |
| ~17:20 | Triage of the validator result, two tooling fixes, re-validation (below) | Claude (maintainer) |
| ~17:40 | Memory review: MP-03 accepted, MP-01 and MP-02 rejected | the owner (`10-memory-accepted.json`) |
| ~17:45 | Cross-review by Codex CLI and Gemini (Antigravity CLI), both OK | `npm run cross-review` |

Claude Code reported the usage at API prices as $0.64 (plan) and $1.76 (execute); on a subscription plan this is
plan usage, not a bill.

## Results
| Case | Manual (browser agent) | Automated spec | Defect |
|---|---|---|---|
| TC-01 add, counter | PASS | passed | |
| TC-02 contents, totals | PASS | passed | |
| TC-03 change quantity | FAIL | **passed** | DEF-01 |
| TC-04 out-of-range quantity | PASS (questioned, below) | passed | |
| TC-05 99 limit on repeated add | FAIL | failed | DEF-02 |
| TC-06 remove | PASS | passed | |
| TC-07 accessible names | FAIL | failed | DEF-03 |
| TC-08 cart storage | not approved | not run | |

## The validator failed first, and the cause was the tooling
The first `npm run validate` failed C5 and C6 (`validation-before-fix.json`, kept unchanged): quoted text "not in
tool-log.jsonl" and screenshots "not found". Triage from the files, before changing anything:

1. **Quotes.** Every quoted value is in `tool-log.jsonl` (for example `cell "$1,400.85"` appears 4 times). The log
   stores replies JSON-encoded, so the quote marks appear as `\"`, and the validator's normaliser undid `\n` but not
   `\"`. Cause: **validator bug** (test/tooling), not invented evidence.
2. **Screenshots.** The agent followed the evidence skill, which said filenames were relative to the MCP output folder.
   Playwright MCP 0.0.86 resolved them from the working directory instead, so the 13 screenshots were saved outside
   the run folder. Cause: **wrong assumption in the skill** (test/tooling).

Fixes (repository, with regression tests): `normalise()` undoes JSON escapes; the evidence skill gives the full path;
the guard hook now blocks any screenshot filename outside the active run's `evidence/` folder. The 13 screenshots were
**copied** into `evidence/` unchanged. Re-validation: **11 of 11 checks pass** (`validation.json`). The evaluation
before the fix is kept as `evaluation-before-fix.json`.

## Triage of the three defects (maintainer's judgement; the defect analyst classed all three as product)
| Defect | Observations | Assessment |
|---|---|---|
| DEF-01 cart total not updated after a quantity change | manual FAIL (one read after about 2 s), automated PASS (retrying assertion) | **unconfirmed**, 1 of 2. Most likely the total updates late; the defect analyst's `automationNote` says the same and that the evidence does not prove it. Not reported as a confirmed bug |
| DEF-02 99-unit limit not enforced when the same product is added again (60 + 60 = 120) | manual FAIL, automated FAIL, screenshot `TC-05-cart-120.png` | **candidate**, 2 of 2 in this run; deviates from FR-4 of the practice PRD. It matches the fictional handover's DH-4, which the analyst flagged as a gap before execution |
| DEF-03 remove controls have no accessible name | manual FAIL, automated FAIL | **candidate**, 2 of 2 in this run; deviates from FR-6 of the practice PRD (the handover was silent on accessibility, gap HG-06) |

"Candidate" because one run is one sample. Deviations are against the practice PRD, not Toolshop's own specification.

## What the scripted evaluation still shows (after the fix)
- **Instruction following: FAIL.** `06-defects.md` has no section named "Defects". Accepted into memory (MP-03).
- **Context isolation: FAIL.** Three agents read a file outside their declared inputs: the smoke tester a browser
  console log, the automation engineer the Playwright config, the memory curator the raw tool log. The curator then
  built two wrong root-cause stories from that log (MP-01, MP-02), which the human review rejected.
- **Not measured:** failure recovery (no probe run), repeatability (needs a second execute run).
- The Opus evaluator questioned TC-04's PASS: its own notes record an HTTP 500 and a console error on the quantity
  update. Left as PASS in the results (that is what the agent recorded), flagged here.

## Cross-review (Codex, Gemini)
Both reviewed the approved cases and the generated spec and answered `needs-changes` (Codex 14 findings, Gemini 9).
Case overlap with the Claude reviewer: both flagged TC-04, TC-05 and TC-07. Both independently found that the TC-05
spec expects a success message on the second add, which the PRD does not require, and that TC-07 checks a fixed list
of controls instead of every control. See `cross-review/`.
