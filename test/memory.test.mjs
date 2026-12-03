import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { evaluateRun } from '../scripts/evaluate-agents.mjs';
import { buildRun } from './fixtures/build-run.mjs';

const repo = resolve(import.meta.dirname, '..');
const proposal = {
  id: 'MP-01', topic: 'environment', title: 'Wait for the catalog', text: 'Wait for the catalog before filtering.',
  evidence: [{ file: 'results.json', quote: 'Catalog   loaded.' }], confidence: 'observed-once',
};

function project(proposals = [proposal]) {
  const dir = mkdtempSync(join(tmpdir(), 'qa-memory-'));
  for (const file of ['config/workflow.json', '.claude/hooks/guard.mjs', 'scripts/validate-run.mjs', 'scripts/memory.mjs']) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    copyFileSync(join(repo, file), join(dir, file));
  }
  const run = join(dir, 'qa-output', 'runs', 'R1');
  const memory = join(dir, 'memory');
  const decisions = join(run, '10-memory-accepted.json');
  mkdirSync(run, { recursive: true });
  writeFileSync(join(dir, 'qa-output', '.active-run'), 'R1');
  writeFileSync(join(run, 'run.json'), JSON.stringify({ runId: 'test-run' }));
  writeFileSync(join(run, 'results.json'), JSON.stringify({ observed: 'Catalog\nloaded.' }));
  writeFileSync(join(run, '10-memory-proposals.json'), JSON.stringify({ proposals }));
  return {
    dir, run, memory, decisions,
    cli: (...args) => spawnSync(process.execPath, [join(dir, 'scripts/memory.mjs'), ...args], { cwd: dir, encoding: 'utf8' }),
    readDecision: () => JSON.parse(readFileSync(decisions, 'utf8')).decisions.at(-1),
    readDecisions: () => JSON.parse(readFileSync(decisions, 'utf8')).decisions,
  };
}

test('accept appends the evidence block and indexes all topic files', () => {
  const fixture = project();
  mkdirSync(fixture.memory);
  writeFileSync(join(fixture.memory, 'workflow-lessons.md'), '# Workflow lessons\n\n### Existing lesson\n');

  const result = fixture.cli('accept', 'MP-01', '--run', fixture.run, '--by', 'QA Reviewer');
  assert.equal(result.status, 0, result.stderr);
  const decision = fixture.readDecision();
  assert.deepEqual(decision, { action: 'accept', acceptedBy: 'QA Reviewer', acceptedAt: decision.acceptedAt, accepted: ['MP-01'], refused: [], note: null });
  assert.equal(new Date(decision.acceptedAt).toISOString(), decision.acceptedAt);
  assert.equal(readFileSync(join(fixture.memory, 'environment.md'), 'utf8'),
    `# Environment\n\n### Wait for the catalog\n\nWait for the catalog before filtering.\n\nSource: run test-run, results.json; accepted by QA Reviewer on ${decision.acceptedAt.slice(0, 10)}; observed-once\n`);
  assert.equal(readFileSync(join(fixture.memory, 'INDEX.md'), 'utf8'),
    '# Memory index\n\n- [environment](environment.md): 1 entries\n- [workflow-lessons](workflow-lessons.md): 1 entries\n');
});

test('accept all refuses missing evidence, absent quotes, unknown topics and outside paths while accepting valid proposals', () => {
  const fixture = project([
    { ...proposal, id: 'MP-02', evidence: [{ file: 'results.json' }, { file: 'missing.json' }] },
    { ...proposal, id: 'MP-03', evidence: [{ file: 'results.json', quote: 'Catalog empty.' }] },
    { ...proposal, id: 'MP-04', topic: 'unknown' },
    { ...proposal, id: 'MP-05', evidence: [{ file: '../../.active-run' }] },
    proposal,
  ]);
  const result = fixture.cli('accept', 'all', '--by', 'Reviewer');
  assert.equal(result.status, 0, result.stderr);
  const decision = fixture.readDecision();
  assert.deepEqual(decision.accepted, ['MP-01']);
  assert.deepEqual(decision.refused, [
    { id: 'MP-02', reason: 'Missing evidence file: missing.json' },
    { id: 'MP-03', reason: 'Evidence quote not found in results.json' },
    { id: 'MP-04', reason: 'Unknown topic: unknown' },
    { id: 'MP-05', reason: 'Evidence file is outside the run folder: ../../.active-run' },
  ]);
  assert.equal(existsSync(join(fixture.memory, 'unknown.md')), false);
});

test('accept skips duplicate titles in the same topic', () => {
  const fixture = project([proposal, { ...proposal, id: 'MP-02' }]);
  const first = fixture.cli('accept', 'MP-01,MP-02', '--by', 'Reviewer');
  assert.equal(first.status, 0, first.stderr);
  assert.match(first.stdout, /MP-02: Skipped.*duplicate title/);
  assert.deepEqual(fixture.readDecision().accepted, ['MP-01']);

  const topic = join(fixture.memory, 'environment.md');
  const previous = readFileSync(topic, 'utf8');
  const second = fixture.cli('accept', 'MP-01', '--by', 'Reviewer');
  assert.equal(second.status, 0, second.stderr);
  assert.match(second.stdout, /MP-01: Skipped.*duplicate title/);
  assert.equal(readFileSync(topic, 'utf8'), previous);
});

test('reject records the reviewer and note without writing project memory', () => {
  const fixture = project();
  const result = fixture.cli('reject', 'all', '--by', 'Reviewer', '--note', 'Gather a second observation');
  assert.equal(result.status, 0, result.stderr);
  const decision = fixture.readDecision();
  assert.equal(decision.acceptedBy, 'Reviewer');
  assert.deepEqual(decision.accepted, []);
  assert.deepEqual(decision.refused, [{ id: 'MP-01', reason: 'Gather a second observation' }]);
  assert.equal(existsSync(fixture.memory), false);
});

test('accept and reject require --by', () => {
  const fixture = project();
  for (const action of ['accept', 'reject']) {
    const result = fixture.cli(action, 'all', '--note', 'Synthetic review');
    assert.equal(result.status, 1);
    assert.match(result.stderr, /--by/);
  }
  assert.equal(existsSync(fixture.memory), false);
  assert.equal(existsSync(fixture.decisions), false);
});

test('default and explicit list print evidence checks without writing', () => {
  const fixture = project([proposal, { ...proposal, id: 'MP-02', evidence: [{ file: 'missing.json' }] }]);
  for (const args of [[], ['list', fixture.run]]) {
    const result = fixture.cli(...args);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /MP-01 \[environment\] Wait for the catalog\s+Text: Wait for the catalog before filtering\.\s+Confidence: observed-once\s+Evidence: results\.json "Catalog   loaded\."\s+Check: OK/);
    assert.match(result.stdout, /MP-02 [\s\S]*?Check: Missing evidence file: missing.json/);
  }
  assert.equal(existsSync(fixture.memory), false);
  assert.equal(existsSync(fixture.decisions), false);
});

test('evaluation allows both early agents to read repository memory before curation', () => {
  const fixture = buildRun();
  const memoryIndex = join(fixture.dir, 'memory', 'environment.md');
  for (const owner of ['requirement-analyst', 'smoke-tester']) {
    fixture.transcript(`${owner}.jsonl`, [{ owner, calls: [['Read', { file_path: memoryIndex }]] }]);
  }
  const { dimensions } = evaluateRun(fixture.run, fixture.dir);
  for (const id of ['context-isolation', 'instruction-following']) {
    assert.deepEqual(dimensions.find((dimension) => dimension.id === id).problems, []);
  }
});

test('product behaviour is accepted only from an approved run whose evidence checks passed', () => {
  const product = { ...proposal, id: 'MP-05', topic: 'product-behaviour', title: 'Counter shows distinct products' };
  const fixture = project([product]);
  let result = fixture.cli('accept', 'MP-05', '--by', 'QA Reviewer');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /MP-05: Refused .*approved run/);
  writeFileSync(join(fixture.run, 'APPROVAL.json'), JSON.stringify({ decision: 'approved', approvedCases: ['TC-01'] }));
  writeFileSync(join(fixture.run, 'validation.json'), JSON.stringify({ checks: [{ id: 'C5', status: 'PASS' }, { id: 'C6', status: 'FAIL' }] }));
  result = fixture.cli('accept', 'MP-05', '--by', 'QA Reviewer');
  assert.match(result.stdout, /MP-05: Refused .*C6/);
  writeFileSync(join(fixture.run, 'validation.json'), JSON.stringify({ checks: [{ id: 'C5', status: 'PASS' }, { id: 'C6', status: 'PASS' }] }));
  result = fixture.cli('accept', 'MP-05', '--by', 'QA Reviewer');
  assert.match(result.stdout, /MP-05: Accepted/);
});

test('a later decision does not erase an earlier one', () => {
  const fixture = project([proposal, { ...proposal, id: 'MP-02', title: 'Second' }]);
  fixture.cli('accept', 'MP-01', '--by', 'A');
  fixture.cli('reject', 'MP-02', '--by', 'B', '--note', 'not yet');
  const decisions = fixture.readDecisions();
  assert.deepEqual(decisions.map((d) => [d.action, d.accepted, d.refused.map((r) => r.id)]), [['accept', ['MP-01'], []], ['reject', [], ['MP-02']]]);
});
