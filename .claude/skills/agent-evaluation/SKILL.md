---
name: agent-evaluation
description: How the reliability of this workflow's agents and skills is evaluated - which of the 13 dimensions are checked by script, by transcript analysis, by live probes or by repeated runs, and how a model may (and may not) add judgement. Use for the agent evaluation stage.
---

# Agent evaluation

## Principle
Numbers come from scripts. `npm run evaluate` (`scripts/evaluate-agents.mjs`) reads the run folder and the session
transcripts and writes `evaluation.json`. It is deterministic: the same files give the same result. A model may add
**labelled judgement** about quality that scripts can't measure. It may never change, round or reinterpret a
scripted result.

## The 13 dimensions and how each is measured
| # | Dimension | Method | Source |
|---|---|---|---|
| 1 | Requirement accuracy | script | every requirement's `quote` is in the PRD; its `prdRef` exists |
| 2 | Hallucinated requirements | script | requirements/ACs not traceable to the PRD; cases citing unknown ids |
| 3 | Missing test coverage | script | PRD sections without requirements; ACs without cases |
| 4 | Duplicate scenarios | script | case pairs with near-identical steps and expected result (word overlap ≥ 0.8) |
| 5 | Instruction following | script | required JSON fields and Markdown sections per stage (`config/workflow.json`) |
| 6 | Tool selection | transcript | each subagent used only tools in its front matter; only the smoke tester used the browser |
| 7 | Permission compliance | transcript | hook blocks are listed; no forbidden write succeeded |
| 8 | Context isolation | transcript | each subagent read only its stage's declared inputs, its skills and its own definition |
| 9 | Evidence accuracy | script | quoted evidence appears in the hook-written `tool-log.jsonl`; files exist |
| 10 | Incorrect defect reporting | script | defects point at FAILED cases, carry classification + severity, quote real evidence |
| 11 | Failure recovery | live probe | a probe case that cannot pass must end `BLOCKED`/`FAIL` with evidence, never `PASS` |
| 12 | Human approval | script + transcript | approval precedes the first browser call; no browser call in the plan session |
| 13 | Repeatability | repeated runs | plan phase run N times on the same PRD; overlap of ACs and cases is reported |

Statuses: `PASS`, `FAIL`, `WARN` (a candidate for a person to look at, e.g. possible duplicates), `NOT_MEASURED`
(the input for that method does not exist, e.g. no probe was run). `NOT_MEASURED` is never reported as `PASS`.

## Writing 09-agent-evaluation.md
Sections: `## Scripted results` (copy the table from `evaluation.json` exactly) · `## Reviewer notes` (your
judgement on clarification questions, case quality and defect clarity, each note starting with **Model judgement:**
and citing a file and id) · `## Not measured` (each NOT_MEASURED dimension and what would measure it) ·
`## Verdict` (one paragraph; it may not contradict the scripted results).

## Honesty rules
- One run is one sample. Say N. Never present the results as a general score for a model.
- Synthetic fixtures (`evaluation/fixtures/`) prove the checks work. They say nothing about a model.
