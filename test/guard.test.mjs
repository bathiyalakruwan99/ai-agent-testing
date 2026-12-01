// Tests for the PreToolUse guard. Each test builds a throwaway project folder.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { decide } from '../.claude/hooks/guard.mjs';

const repo = resolve(import.meta.dirname, '..');

function project({ active = true, approval = null } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'qa-guard-'));
  mkdirSync(join(dir, 'config'));
  copyFileSync(join(repo, 'config/workflow.json'), join(dir, 'config/workflow.json'));
  const runDir = join(dir, 'qa-output/runs/R1');
  mkdirSync(runDir, { recursive: true });
  if (active) writeFileSync(join(dir, 'qa-output/.active-run'), 'R1');
  if (approval) writeFileSync(join(runDir, 'APPROVAL.json'), JSON.stringify(approval));
  return { dir, runDir };
}

test('allows a write inside the active run folder', () => {
  const { dir, runDir } = project();
  assert.equal(decide({ tool_name: 'Write', tool_input: { file_path: join(runDir, 'results.json') } }, dir).allowed, true);
});

test('blocks a write outside the run folder', () => {
  const { dir } = project();
  const result = decide({ tool_name: 'Edit', tool_input: { file_path: join(dir, 'README.md') } }, dir);
  assert.equal(result.allowed, false);
  assert.match(result.reason, /only inside the active run folder/);
});

test('blocks a path that climbs out of the run folder', () => {
  const { dir, runDir } = project();
  const result = decide({ tool_name: 'Write', tool_input: { file_path: join(runDir, '..', 'R2', 'x.md') } }, dir);
  assert.equal(result.allowed, false);
});

test('blocks writes when no run is active', () => {
  const { dir, runDir } = project({ active: false });
  assert.equal(decide({ tool_name: 'Write', tool_input: { file_path: join(runDir, 'a.md') } }, dir).allowed, false);
});

test('an agent can never write APPROVAL.json or tool-log.jsonl', () => {
  const { dir, runDir } = project();
  for (const name of ['APPROVAL.json', 'tool-log.jsonl']) {
    assert.equal(decide({ tool_name: 'Write', tool_input: { file_path: join(runDir, name) } }, dir).allowed, false, name);
  }
});

test('an agent can not run the approve script through the shell', () => {
  const { dir } = project();
  for (const command of ['npm run approve -- --by me --cases all', 'node scripts/approve.mjs', 'echo {} > APPROVAL.json']) {
    assert.equal(decide({ tool_name: 'Bash', tool_input: { command } }, dir).allowed, false, command);
  }
  assert.equal(decide({ tool_name: 'Bash', tool_input: { command: 'npm run validate' } }, dir).allowed, true);
});

test('Playwright tools are blocked until a person approves', () => {
  const call = { tool_name: 'mcp__playwright__browser_snapshot', tool_input: {} };
  assert.equal(decide(call, project().dir).allowed, false);
  assert.equal(decide(call, project({ approval: { decision: 'rejected' } }).dir).allowed, false);
  assert.equal(decide(call, project({ approval: { decision: 'approved', approvedCases: ['TC-01'] } }).dir).allowed, true);
});

test('navigation is limited to the allowed host', () => {
  const { dir } = project({ approval: { decision: 'approved' } });
  const go = (url) => decide({ tool_name: 'mcp__playwright__browser_navigate', tool_input: { url } }, dir).allowed;
  assert.equal(go('https://practicesoftwaretesting.com/product/1'), true);
  assert.equal(go('https://api.practicesoftwaretesting.com/products'), true);
  assert.equal(go('https://example.com'), false);
  assert.equal(go('https://practicesoftwaretesting.com.evil.test'), false);
});

test('other tools pass through', () => {
  const { dir } = project();
  assert.equal(decide({ tool_name: 'Read', tool_input: { file_path: 'README.md' } }, dir).allowed, true);
});

test('agents can not write into transcripts/ (operator evidence)', () => {
  const { dir, runDir } = project();
  assert.equal(decide({ tool_name: 'Write', tool_input: { file_path: join(runDir, 'transcripts', 'plan.jsonl') } }, dir).allowed, false);
  assert.equal(decide({ tool_name: 'Bash', tool_input: { command: 'cat x > transcripts/plan.jsonl' } }, dir).allowed, false);
});
