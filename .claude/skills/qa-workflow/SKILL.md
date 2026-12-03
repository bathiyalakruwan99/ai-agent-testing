---
name: qa-workflow
description: Runs the agentic QA workflow for one PRD in two phases - "plan" (requirement analysis, test design, independent coverage review, then stop for human approval) and "execute" (browser smoke testing, defect analysis, report, validation, agent evaluation). Use when the user asks to run, plan or execute the QA workflow.
---

# QA workflow (orchestrator)

You coordinate. Specialist subagents do the work and hand over through **files in the run folder**. Give each
subagent only the paths its stage lists in `config/workflow.json` (`stages[].reads`). Don't summarise one stage's
output for the next: pass the file path.

## Before anything
Run `npm run check-plan`. It prints the run folder and the PRD (or says there is no active run: then stop and tell
the user `npm run new-run`). Use only the commands listed in this skill; other shell commands are not permitted.

## Phase "plan"
1. **requirement-analyst**: "PRD: `<prd path>`. Run folder: `<run folder>`."
2. `npm run check-plan`: `01-requirements.json` must be OK. Then **test-designer**: PRD path + run folder.
3. `npm run check-plan`: `test-cases.json` must be OK with no uncovered ACs. Then **test-reviewer**: PRD path + run
   folder. (It reviews; it does not edit.)
4. **Stop.** In at most 10 lines tell the user: number of requirements, ACs, clarification questions, developer
   handover gaps (if the run has a handover), cases; the
   reviewer's verdict and its high findings; the files to read (`02-test-cases.md`, `03-coverage-review.md`); and the
   commands `npm run approve` (shows the summary) and `npm run approve -- --by "<name>" --cases all` (or a list, or
   `--reject --note "..."`). Never write `APPROVAL.json` and never continue to execution in the same turn.

## Phase "execute"
1. Read `APPROVAL.json`. Missing or not `approved` → stop and say so.
2. **smoke-tester**: run folder path.
2b. **automation-engineer**: run folder path. Then run `npm run automation` and quote its summary line exactly. If
   it refuses (not approved, reseed window), report that and continue with defect analysis; C10/C11 will show it.
3. **defect-analyst**: PRD path + run folder.
4. **qa-reporter**: run folder.
5. Run `npm run validate` and quote its PASS/FAIL lines exactly.
6. Run `npm run evaluate` and quote its table exactly.
7. **agent-evaluator**: run folder + PRD path.
8. **memory-curator**: run folder path. Never accept its proposals yourself.
9. Final message: result counts, defect ids and titles, validator result, evaluation table, the number of memory
   proposals with the command `npm run memory` (review) and `npm run memory -- accept <ids> --by "<name>"`, and
   where the files are.

## Rules
- Evidence first. A blocked tool call is reported, never worked around.
- If a check fails, name the stage that produced the problem. Don't edit agents' outputs to make checks pass.
- Models: analysis, design and execution on `sonnet`; independent review and evaluation judgement on `opus`
  (a different model from the authors); report formatting on `haiku`; validation and scoring are scripts.
