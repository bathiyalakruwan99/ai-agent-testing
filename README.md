# ai-agent-testing

A QA workflow run by Claude Code agents, with the controls that make an agent's test results trustworthy: a human
approval gate, hook-enforced permissions, evidence recorded independently of the agents, and deterministic scripts
that check and evaluate everything the agents claim.

The system under test is the public [Toolshop](https://practicesoftwaretesting.com) practice shop. The input is a
fictional PRD for its shopping cart ([prd/toolshop-cart-prd.md](prd/toolshop-cart-prd.md)).

## Why

An AI agent can write test cases and drive a browser, but its output is only useful if you can tell what it really
did. This repository shows one way to get there:

- every stage hands over through files, so each step can be reviewed;
- a person approves what may run against the live site;
- hooks block what instructions alone cannot guarantee;
- scripts, not models, decide whether the evidence is real and how reliable the agents were.

## How it works

```text
PRD ─► requirement-analyst ─► test-designer ─► test-reviewer ─► [ HUMAN APPROVAL ] ─► smoke-tester ─► defect-analyst ─► qa-reporter
        requirements, ACs,      detailed          independent        npm run approve       Playwright MCP    product / test /     execution
        questions, test areas   scenarios         coverage review    (agents blocked)      + screenshots     environment triage   report
                                                                                                   │
                                     hook: tool-log.jsonl (raw browser replies, agents can't write it)
                                                                                                   ▼
                                        npm run validate (8 run checks) ─► npm run evaluate (13 agent dimensions) ─► agent-evaluator
```

| Part | Where | What it does |
|---|---|---|
| Agents | `.claude/agents/*.md` | seven roles; each has its own model, tool list and inputs |
| Skills | `.claude/skills/*/SKILL.md` | reusable procedures and output formats (requirement analysis, test-case generation, coverage review, smoke testing, evidence collection, defect reporting, agent evaluation) and the `qa-workflow` orchestrator |
| Hooks | `.claude/hooks/guard.mjs`, `tool-log.mjs` | block writes outside the run folder, any agent attempt at approval, browser use before approval, other hosts; record every raw browser reply |
| Workflow | `config/workflow.json` | stages, what each reads and writes, required sections |
| Scripts | `scripts/*.mjs` | start a run, approve, check, validate, evaluate, summarise transcripts (Node, no dependencies) |

Models: analysis, design and execution on Sonnet; the independent reviewer and the evaluator on Opus (a different
model from the authors); report formatting on Haiku; validation and scoring are scripts. See
[docs/model-delegation.md](docs/model-delegation.md) and [docs/context-engineering.md](docs/context-engineering.md).

## What works without Claude Code

```powershell
npm test          # 34 offline tests: hooks, run validator, 13-dimension evaluator (synthetic fixtures)
npm run check     # structure check: agent/skill front matter, JSON, links
```
Node 22 or newer. No dependencies to install. The synthetic fixtures prove the checks work; they are not
measurements of any model.

## Running the live workflow (needs Claude Code)

Step by step, including the headless commands used for the recorded runs: [docs/walkthrough.md](docs/walkthrough.md).

```powershell
npm run new-run                                     # 1. start a run
# 2. in Claude Code: "Run the qa-workflow skill, phase plan."
npm run approve                                     # 3. read the summary and the reviewer's findings
npm run approve -- --by "Your Name" --cases all     #    then decide (or a list of ids, or --reject)
# 4. in Claude Code: "Run the qa-workflow skill, phase execute."
npm run validate; npm run evaluate                  # 5. scripted checks (the execute phase runs them too)
```

## Recorded results

Live runs are recorded in `examples/` with their date, models and transcripts. Not yet added: the first approved
execution run is pending.

## Limits

- One live run is one sample. Plan runs on the same PRD differ noticeably in size; the evaluator reports that
  spread instead of hiding it.
- The demo site resets its data hourly and is not under our control; results describe the run they came from.
- Browser runs happen locally. CI runs only the offline checks.
- The PRD is a practice document, not Toolshop's specification. Deviations are against the practice PRD.

## History

Version 1 of this repository was a Python test harness for a fictional support chatbot with a mock model. It is kept
unchanged at tag `v1-python-mock-agent` and branch `archive/v1-python`.

## Licence

MIT. Toolshop is a separate project with its own licence; this repository only tests its public demo.
