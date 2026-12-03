# AGENTS.md

Instructions for coding assistants other than Claude Code (for example Codex) working in this repository. Claude
Code reads `CLAUDE.md`; the rules are the same.

- This repository is a QA workflow, not an application. The workflow itself runs in Claude Code (agents in
  `.claude/agents/`, skills in `.claude/skills/`, hooks in `.claude/hooks/`, MCP in `.mcp.json`).
- When you maintain it, you change the deterministic parts: `scripts/`, `test/`, `config/workflow.json`.
  `config/workflow.json` is the single source of truth; scripts and hooks read it, so don't copy its values.
- Never create or edit `APPROVAL.json`, `tool-log.jsonl`, `automation-results.json` or anything under
  `qa-output/runs/*/transcripts/`. Those are written by a person, a hook or a script.
- Tests are offline and use synthetic fixtures (`test/fixtures/`). Don't make them call the live site.
- Prove a change with `npm test` and `npm run check`. Report the counts you saw, not the counts you expect.
- The system under test is the public Toolshop demo (<https://practicesoftwaretesting.com>) only.
