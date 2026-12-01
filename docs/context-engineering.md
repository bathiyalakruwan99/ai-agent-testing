# Context engineering in this workflow

"Context engineering" here means deciding **what each model sees, and nothing more**, so it stays accurate and
cheap. This repository does it in five concrete ways.

## 1. Small always-on instructions, big on-demand procedures
| Layer | Loaded | Size | Holds |
|---|---|---|---|
| `CLAUDE.md` | every session | ~30 lines | the six rules that must never be forgotten (evidence first, approval gate, write scope, …) |
| `.claude/skills/*/SKILL.md` | only when a stage needs it | 40–70 lines each | procedures and formats: how to design tests, capture evidence, report defects |
| `.claude/agents/*.md` | only inside that subagent | 30–40 lines each | one role, its inputs, its output, its rules |

The test-design techniques are not in `CLAUDE.md`, because the executor never needs them.

## 2. One role per subagent, with its own context window
Each subagent starts fresh. The test executor never sees the requirement analysis or the defect triage rules. It
sees the approved cases and the evidence procedure. That keeps a long browser session from crowding out the
instructions it needs.

## 3. Handoffs through files, not chat
Stages hand over through files in the run folder (`config/workflow.json` lists what each stage reads and writes).
The orchestrator passes **paths**, not file contents. Benefits:
- each stage's input is exactly reproducible (it's on disk);
- a person can review any handoff, and the approval gate reviews one of them (`02-test-cases.md`);
- the deterministic validator can check every stage's output afterwards.

## 4. Least-privilege tools
The `tools:` line in each agent's front matter is its whole toolbox. The analyst and the designer can read and write
files but cannot open a browser. Only the executor has Playwright tools, and the reporter can't search. A model
can't misuse a tool it doesn't have.

## 5. Hooks enforce what instructions only ask for
Instructions can be ignored; hooks can't. `.claude/hooks/guard.mjs` runs before every file write, shell command and
browser action, and blocks:
- writes outside the active run folder;
- any agent attempt to write `APPROVAL.json` or the evidence log, or to run the approve script;
- every Playwright tool until a person has approved;
- navigation to any host except the system under test.

`.claude/hooks/tool-log.mjs` records every raw browser reply. The agents' claims are later checked against that
record, so evidence the agents invent is detected.

## Isolating the run from the operator's own setup
The recorded run used `--setting-sources project,local --strict-mcp-config --mcp-config .mcp.json`. That loads only
this repository's settings, agents, skills and MCP server, not anything from the operator's personal Claude Code
configuration. A check before the run listed the agents, skills, MCP servers and CLAUDE.md files the session could
see; only this repository's (plus Claude Code's built-ins) were present.
