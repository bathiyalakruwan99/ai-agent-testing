# ai-agent-testing — project instructions

This repository is a QA workflow, not an application. Claude Code runs it through the `qa-workflow` skill.

## Rules for every session
- **Evidence first.** Nothing is PASS, FAIL or a defect without evidence recorded in the run folder.
- **Human approval gate.** Browser execution starts only after a person writes `APPROVAL.json` with
  `npm run approve`. Never write or edit `APPROVAL.json`, and never run the approve script.
- **Write scope.** Agents write only inside the active run folder `qa-output/runs/<run id>/`. A hook enforces this.
- **System under test.** Only <https://practicesoftwaretesting.com>, public pages, guest shopper. No accounts, no
  direct API calls, no load. A hook blocks other hosts.
- **Handoffs through files.** Each stage reads the files listed for it in `config/workflow.json` and writes its own.
  Don't paste large files into chat; pass paths.
- **Blocked means stop.** If a hook blocks a tool call, report it. Don't look for another way to do the same thing.

## Where things are
- Agents: `.claude/agents/` · Skills: `.claude/skills/` · Hooks: `.claude/hooks/` · Settings: `.claude/settings.json`
- Workflow definition: `config/workflow.json` · Input PRDs: `prd/`
- Scripts (deterministic, Node, no dependencies): `scripts/` · Tests for them: `test/`

## Maintaining this repo
The guard hook blocks edits outside a run folder, on purpose. To change the repo itself, start Claude Code with the
hooks off for that session (`QA_GUARD=off claude`, PowerShell: `$env:QA_GUARD='off'; claude`) or edit by hand.
