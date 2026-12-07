# ai-agent-testing

A QA workflow run by Claude Code agents, with the controls that make an agent's test results trustworthy: a human
approval gate, hook-enforced permissions, evidence recorded independently of the agents, and deterministic scripts
that check and evaluate everything the agents claim.

The system under test is the public [Toolshop](https://practicesoftwaretesting.com) practice shop. The inputs are a
fictional PRD for its shopping cart ([prd/toolshop-cart-prd.md](prd/toolshop-cart-prd.md)) and a fictional developer
handover for the same feature ([handover/toolshop-cart-prd.md](handover/toolshop-cart-prd.md)), which deliberately
disagrees with the PRD in a few places, as real handovers do.

## Why

An AI agent can write test cases and drive a browser, but its output is only useful if you can tell what it really
did. This repository shows one way to get there:

- every stage hands over through files, so each step can be reviewed;
- a person approves what may run against the live site;
- hooks block what instructions alone cannot guarantee;
- scripts, not models, decide whether the evidence is real and how reliable the agents were.

## How it works

```mermaid
flowchart TD
    A[PRD + developer handover] --> B[requirement-analyst<br/>requirements, ACs, questions,<br/>handover gaps]
    B --> C[test-designer<br/>test cases, each gap targeted]
    C --> D[test-reviewer on a different model<br/>independent coverage review]
    D --> E{Human approval<br/>npm run approve}
    E -->|rejected| C
    E -->|approved| F[smoke-tester<br/>Playwright MCP, real browser]
    F --> G[automation-engineer<br/>one Playwright spec]
    G --> H[npm run automation<br/>no model]
    F --> I[defect-analyst<br/>product / test / environment / data]
    H --> I
    I --> J[qa-reporter]
    J --> K[npm run validate<br/>11 run checks, no model]
    K --> L[npm run evaluate<br/>13 agent dimensions + agent-evaluator]
    L --> M[memory-curator<br/>proposes lessons with evidence]
    M --> N{Human review<br/>npm run memory -- accept}
    N --> O[(memory/<br/>read by the next run)]
    O -.-> B
    T[(tool-log.jsonl<br/>raw browser replies,<br/>written by a hook)] -.-> K
```

Hooks enforce what instructions alone cannot: agents write only inside the active run folder, cannot approve, cannot
use the browser before approval, and cannot leave the allowed host. A second hook records every raw browser reply, so
the validator compares the agents' claims with what the browser actually returned.

| Part | Where | What it does |
|---|---|---|
| Agents | `.claude/agents/*.md` | fifteen roles; each has its own model, tool list and inputs |
| Skills | `.claude/skills/*/SKILL.md` | reusable procedures and output formats (requirement analysis, test-case generation, coverage review, smoke testing, evidence collection, test automation, defect reporting, agent evaluation, memory curation) and the `qa-workflow` orchestrator |
| Hooks | `.claude/hooks/guard.mjs`, `tool-log.mjs` | block writes outside the run folder, any agent attempt at approval, browser use before approval, other hosts; record every raw browser reply |
| Workflow | `config/workflow.json` | stages, what each reads and writes, required sections |
| Scripts | `scripts/*.mjs` | start a run, approve, check, run the automated spec, validate, evaluate, optional cross-model review, summarise transcripts (Node; Playwright is the only dependency) |

Models: analysis, design and execution on Sonnet; the independent reviewer and the evaluator on Opus (a different
model from the authors); report formatting on Haiku; validation and scoring are scripts. See
[docs/model-delegation.md](docs/model-delegation.md) and [docs/context-engineering.md](docs/context-engineering.md).

## Feature matrix

The automated check column names checks of behaviour or outputs. The repository structure check also covers all
agent definitions. A dash in “Run live” means the [run metadata](examples/2026-12-03T1639-toolshop-cart-prd/run.json)
and [run notes](examples/2026-12-03T1639-toolshop-cart-prd/RUN-NOTES.md) do not establish a recorded invocation.

| Feature | Defined | Has automated check | Run live |
|---|---|---|---|
| requirement-analyst | Yes | Yes (C1, C9) | 2026-12-03T1639 |
| test-designer | Yes | Yes (C2, C9) | 2026-12-03T1639 |
| test-reviewer | Yes | Yes (C1 checks review output exists) | 2026-12-03T1639 |
| smoke-tester | Yes | Yes (C3–C5, C8) | 2026-12-03T1639 |
| automation-engineer | Yes | Yes (C10) | 2026-12-03T1639 |
| defect-analyst | Yes | Yes (C6, C11) | 2026-12-03T1639 |
| qa-reporter | Yes | Yes (C7) | 2026-12-03T1639 |
| agent-evaluator | Yes | No dedicated output check | 2026-12-03T1639 |
| memory-curator | Yes | Yes (memory proposal evidence checks) | 2026-12-03T1639 |
| figma-reviewer | Yes | No | — |
| manual-tester | Yes | No | — |
| api-tester | Yes | No | — |
| evidence-collector | Yes | No | — |
| regression-tester | Yes | No | — |
| release-reporter | Yes | No | — |
| Plan phase | Yes | Yes (plan structure and coverage checks) | 2026-12-03T1639 |
| Execute phase | Yes | Yes (approval, evidence and result checks) | 2026-12-03T1639 |
| Memory governance | Yes | Yes (acceptance and guard tests) | 2026-12-03T1639 |
| Cross-model review | Yes | Yes (cross-review tests with fake runners) | 2026-12-03T1639 |
| Plan checker (`npm run check-plan`) | Yes | Yes (offline plan checker test) | — |
| Run validator (`npm run validate`) | Yes | Yes (C1–C11 fixture tests) | 2026-12-03T1639 |
| Scripted evaluator (`npm run evaluate`) | Yes | Yes (evaluator fixture tests) | 2026-12-03T1639 |
| Repository structure checker (`npm run check`) | Yes | Yes (runs in offline CI) | — |

## Run checks (`npm run validate`)
| Check | Catches |
|---|---|
| C1 | a stage that left no output |
| C2 | an acceptance criterion with no test case, or a case citing one that does not exist |
| C3 | browser activity before the human approval |
| C4 | a result for a case nobody approved, or an approved case with no result |
| C5 | evidence that is missing, or quoted text that is not in the raw browser log |
| C6 | a failed case with no defect, or a defect on a case that did not fail |
| C7 | a report that skips or invents case or defect ids |
| C8 | navigation to a host outside the allow-list |
| C9 | developer handover gaps that are misquoted, point at unknown PRD/handover items, or have no test case |
| C10 | automated tests that do not trace to approved cases, leave the allowed host, or use `only` / `skip` / fixed waits |
| C11 | manual and automated results that disagree without the defect analyst's explanation |

Each check is proven by an offline test on a synthetic good run and a synthetic bad run.

## Project memory (governed)

[memory/](memory/) holds what earlier runs taught: how the demo site behaves, what went wrong in the workflow and
what was changed, and (once a run is approved and validated) confirmed product behaviour. The requirement analyst and
the smoke tester read it at the start of a run.

Agents never write it. After a run the `memory-curator` proposes at most five lessons, each with evidence files from
the run; a person reviews them with `npm run memory` and accepts with `npm run memory -- accept MP-01,MP-02 --by
"<name>"`. The script refuses a proposal whose evidence file or quote is not in the run folder, and the guard hook
blocks agents from accepting, the same way it blocks approval. Every entry records its run, evidence, reviewer and
whether it was seen once or repeatedly.

## What works without Claude Code

```powershell
npm ci            # installs @playwright/test (no browser needed for the tests)
npm test          # 88 offline tests: hooks, run validator, automation runner, 13-dimension evaluator (synthetic fixtures)
npm run check     # structure check: agent/skill front matter, JSON, links
```
Node 22 or newer. The synthetic fixtures prove the checks work; they are not measurements of any model.

## Running the live workflow (needs Claude Code)

Step by step, including the headless commands used for the recorded runs: [docs/walkthrough.md](docs/walkthrough.md).

```powershell
npm run new-run                                     # 1. start a run
# 2. in Claude Code: "Run the qa-workflow skill, phase plan."
npm run approve                                     # 3. read the summary and the reviewer's findings
npm run approve -- --by "Your Name" --cases all     #    then decide (or a list of ids, or --reject)
# 4. in Claude Code: "Run the qa-workflow skill, phase execute."   (includes npm run automation)
npm run validate; npm run evaluate                  # 5. scripted checks (the execute phase runs them too)
npm run cross-review                                # 6. optional: Codex CLI and Gemini (agy) review the cases and spec
```

## Recorded results

**[examples/2026-12-03T1639-toolshop-cart-prd](examples/2026-12-03T1639-toolshop-cart-prd/)**: the first approved
end-to-end run, with transcripts, raw browser log, screenshots, the generated spec and every stage's output.
Read [RUN-NOTES.md](examples/2026-12-03T1639-toolshop-cart-prd/RUN-NOTES.md) first. One run is one sample.

| | Result |
|---|---|
| Plan | 8 requirements, 18 acceptance criteria, 9 clarification questions, 6 developer-handover gaps (4 differ, 1 missing, 1 extra; the fictional handover was written with 5 planted gaps), 8 test cases |
| Independent review (Opus) | needs-changes; high finding: TC-08 could never fail |
| Human approval | TC-01..TC-07 approved, **TC-08 excluded** because of that finding |
| Execution | 4 PASS, 3 FAIL by the browser agent; automated spec 5 passed, 2 failed |
| Defects | 2 candidates seen manually and automated (99-unit limit on repeated add; remove buttons without accessible names), 1 unconfirmed (manual and automated disagree) |
| Validator | first C5/C6 FAIL, traced to **two bugs in this repository's own tooling**, fixed with regression tests; then 11 of 11 PASS. The before-fix result is kept |
| Evaluation | 7 PASS, 2 WARN, **2 FAIL** (a missing report section; agents reading outside their inputs), 2 not measured |
| Memory | 3 proposals; the person accepted 1 and rejected 2 whose root cause was wrong |
| Cross-review | Codex and Gemini both reviewed the cases and spec (needs-changes, 14 and 9 findings) |

The earlier plan-only runs (2026-12-01) were kept locally; what they taught is in
[memory/workflow-lessons.md](memory/workflow-lessons.md).

## Limits

- One live run is one sample. Plan runs on the same PRD differ noticeably in size; the evaluator reports that
  spread instead of hiding it.
- The demo site resets its data hourly and is not under our control; results describe the run they came from.
- Browser runs happen locally. CI runs only the offline checks.
- The guard hook reads the text of each shell command; it is a second line of defence, not a sandbox. The real
  boundary in a headless run is the `--allowedTools` list, which permits only the named npm scripts (see
  [docs/walkthrough.md](docs/walkthrough.md)). In an interactive session the person at the keyboard approves every
  other command.
- The PRD and the developer handover are practice documents, not Toolshop's specification or code. Deviations are
  against the practice PRD.
- The automated spec is written by an agent from one run's observations; it is evidence for that run, not a
  maintained regression suite (see the sibling playwright-test-framework repository for that).

## My role, and where AI helped

I designed the workflow from my day-to-day QA work: the stages, what each agent may read and write, the approval
gate, the hooks, the evidence rules, the 11 run checks and the 13 evaluation dimensions, and the failure triage
(product / test / environment / data). Claude Code wrote much of the Markdown and scripts with me; Codex CLI wrote
parts of the scripts and tests in isolated worktrees, and Gemini drafted the fictional developer handover. Every
worker's output was reviewed and its tests re-run before it was accepted. Details and the line between "used to
build" and "used in a recorded run": [docs/model-delegation.md](docs/model-delegation.md).

## History

Version 1 of this repository was a Python test harness for a fictional support chatbot with a mock model. It is kept
unchanged at tag `v1-python-mock-agent` and branch `archive/v1-python`.

## Licence

MIT. Toolshop is a separate project with its own licence; this repository only tests its public demo.
