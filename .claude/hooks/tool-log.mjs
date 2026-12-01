#!/usr/bin/env node
// PostToolUse hook for Playwright MCP tools. It appends the raw tool call and the raw tool reply to
// <active run>/tool-log.jsonl. The agent cannot edit this log (guard.mjs only allows writes it makes
// through Write/Edit, and the log is written here by the hook, not by the agent), so it is the
// independent record that scripts/validate-run.mjs checks the agent's claims against.
import { readFileSync, appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { activeRunDir } from './guard.mjs';

const call = JSON.parse(readFileSync(0, 'utf8') || '{}');
const projectDir = process.env.CLAUDE_PROJECT_DIR ?? call.cwd ?? process.cwd();
const config = JSON.parse(readFileSync(resolve(projectDir, 'config/workflow.json'), 'utf8'));
const runDir = activeRunDir(config, projectDir);

if (runDir && String(call.tool_name).startsWith('mcp__playwright__')) {
  const entry = {
    at: new Date().toISOString(),
    tool: call.tool_name,
    input: call.tool_input,
    response: call.tool_response,
  };
  appendFileSync(resolve(runDir, 'tool-log.jsonl'), `${JSON.stringify(entry)}\n`);
}
