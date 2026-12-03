# Walkthrough: run the workflow yourself

You need Node.js 22 or newer and Claude Code. Playwright MCP is downloaded by `npx` the first time it starts.
Run every command from the repository folder.

## 1. Start a run (you)
```powershell
npm run new-run            # uses the PRD in prd/; or: npm run new-run -- toolshop-cart-prd
```
This creates `qa-output/runs/<time>-<prd>/` (with `evidence/` and `transcripts/`) and marks it active. The hooks and
the scripts work on the active run. Avoid running the execute phase between hh:57 and hh:05 UTC: the demo shop
resets its data on the hour.

## 2. Plan phase (Claude Code)
Interactive: `claude`, then `Run the qa-workflow skill, phase plan.`

Headless, isolated from your personal Claude Code setup, with a transcript the evaluator can read:
```powershell
$run = Get-Content qa-output/.active-run
claude -p "Run the qa-workflow skill, phase plan." --setting-sources project,local --strict-mcp-config --mcp-config .mcp.json --model sonnet --permission-mode acceptEdits --allowedTools "Bash(npm run check-plan*)" --output-format stream-json --verbose > "qa-output/runs/$run/transcripts/plan.jsonl"
```
Outputs: `01-requirements.json` + `01-requirement-analysis.md` (requirements, ACs, clarification questions, test
areas), `test-cases.json` + `02-test-cases.md`, `03-coverage-review.json` + `03-coverage-review.md` (independent
review). Then the workflow **stops**.

## 3. Human approval (you)
```powershell
npm run approve                                                        # shows the cases and the reviewer's findings
npm run approve -- --by "Your Name" --cases all
npm run approve -- --by "Your Name" --cases TC-01,TC-03 --note "the rest next sprint"
npm run approve -- --by "Your Name" --reject --note "FR-4 needs a boundary case"
```
Until this step every Playwright tool call is blocked by the guard hook, and agents can't write `APPROVAL.json`.
Try asking Claude to approve for you and watch the hook refuse.

## 4. Execute phase (Claude Code)
```powershell
claude -p "Run the qa-workflow skill, phase execute." --setting-sources project,local --strict-mcp-config --mcp-config .mcp.json --model sonnet --permission-mode acceptEdits --allowedTools "mcp__playwright" "Bash(npm run automation*)" "Bash(npm run validate*)" "Bash(npm run evaluate*)" "Bash(npm run check-plan*)" --output-format stream-json --verbose > "qa-output/runs/$run/transcripts/execute.jsonl"
```
(`--allowedTools` is needed headless until you have opened the folder once in interactive Claude Code and trusted it.)

The smoke tester drives a headless browser and saves screenshots to `evidence/`; a hook copies every raw browser reply
into `tool-log.jsonl`. Then: `defects.json` + `06-defects.md`, `07-report.md`, `validation.json`, `evaluation.json`,
and the evaluator's `09-agent-evaluation.md`. After the smoke tester, the automation engineer writes
`automation/cart.spec.ts` and the orchestrator runs `npm run automation` (`automation-results.json`); at the end the
memory curator writes `10-memory-proposals.json`.

Then, as a person:
```powershell
npm run cross-review                               # optional: Codex CLI + Gemini (agy) review cases and spec
npm run memory                                     # read the memory proposals and their evidence
npm run memory -- accept MP-01,MP-02 --by "Your Name"   # or: reject MP-03 --by "Your Name" --note "why"
```

## 5. Optional measurements
```powershell
npm run new-probe        # failure-recovery probe: one case that cannot pass; approve it, then run the smoke-tester
npm run evaluate -- qa-output/runs/<run> --probe qa-output/runs/<probe run> --repeat qa-output/runs/<run 2>,qa-output/runs/<run 3>
node scripts/summarize-transcript.mjs qa-output/runs/<run>/transcripts/*.jsonl
```
Repeatability needs two or more plan runs of the same PRD.

## Debugging
| Symptom | Look at |
|---|---|
| "No active run" from the guard | `qa-output/.active-run`; run `npm run new-run` |
| Browser tools blocked | `APPROVAL.json` in the run folder: `"decision": "approved"`? |
| Validator C5 fails | the quoted text in `results.json` vs `tool-log.jsonl` (search for it) |
| Evaluator says NOT_MEASURED | the input for that method is missing (no transcripts, no probe, fewer than 2 runs) |
| A hook seems not to run | `claude --debug`; or test it directly: `'{"tool_name":"Write","tool_input":{"file_path":"x"}}' \| node .claude/hooks/guard.mjs` |
| Offline tests | `npm test` |
