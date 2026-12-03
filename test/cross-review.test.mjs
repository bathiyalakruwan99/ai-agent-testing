// Cross-model review (scripts/cross-review.mjs) on a SYNTHETIC run. No real CLI is called: a fake runner stands in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildPrompt, runCrossReview } from '../scripts/cross-review.mjs';

const config = JSON.parse(readFileSync(resolve(import.meta.dirname, '../config/workflow.json'), 'utf8'));

function syntheticRun() {
  const run = mkdtempSync(join(tmpdir(), 'qa-cross-'));
  const json = (name, value) => writeFileSync(join(run, name), JSON.stringify(value));
  json('APPROVAL.json', { decision: 'approved', approvedAt: '2026-01-01T10:00:00Z', approvedCases: ['TC-01', 'TC-02'] });
  json('test-cases.json', { cases: [
    { id: 'TC-01', title: 'Add one unit', acceptanceCriteria: ['AC-01'], expected: 'Counter shows 1' },
    { id: 'TC-02', title: 'Remove', acceptanceCriteria: ['AC-02'], expected: 'Row disappears' },
    { id: 'TC-03', title: 'Not approved', acceptanceCriteria: ['AC-03'], expected: 'SECRET-UNAPPROVED' },
  ] });
  json('results.json', { cases: [{ id: 'TC-01', status: 'PASS' }, { id: 'TC-02', status: 'FAIL' }] });
  json('01-requirements.json', { requirements: [{ id: 'REQ-01', acceptanceCriteria: [{ id: 'AC-01', text: 'AC-ONE-TEXT' }] }] });
  json('03-coverage-review.json', { verdict: 'ready', findings: [{ id: 'RV-01', cases: ['TC-02'], severity: 'low' }] });
  mkdirSync(join(run, 'automation'));
  writeFileSync(join(run, 'automation/cart.spec.ts'), "test('TC-01 Add one unit', async () => {});");
  return run;
}

const reply = (findings, verdict = 'needs-changes') => () => ({ status: 0, stdout: `noise ${JSON.stringify({ findings, verdict })} tail` });
const read = (run, name) => JSON.parse(readFileSync(join(run, 'cross-review', name), 'utf8'));

test('the prompt holds only approved cases and the spec source', () => {
  const run = syntheticRun();
  const prompt = buildPrompt({
    approval: JSON.parse(readFileSync(join(run, 'APPROVAL.json'), 'utf8')),
    testCases: JSON.parse(readFileSync(join(run, 'test-cases.json'), 'utf8')),
    specs: [{ name: 'cart.spec.ts', source: 'SPEC-SOURCE-MARKER' }],
  });
  assert.match(prompt, /TC-01/);
  assert.match(prompt, /SPEC-SOURCE-MARKER/);
  assert.doesNotMatch(prompt, /SECRET-UNAPPROVED/);
});

test('a valid reply is saved as OK with agreement against the Claude reviewer', () => {
  const run = syntheticRun();
  const summary = runCrossReview(run, config, { only: 'codex', runner: reply([
    { case: 'TC-01', type: 'weak-assertion', severity: 'medium', text: 'Counter only.' },
    { case: 'TC-02', type: 'other', severity: 'low', text: 'Fine.' },
  ]) });
  assert.equal(read(run, 'codex.json').status, 'OK');
  assert.deepEqual(summary.reviewers[0].agreement, { both: ['TC-02'], crossOnly: ['TC-01'], claudeOnly: [] });
  assert.equal(summary.reviewers[0].counts.findings, 2);
});

test('a missing CLI is NOT_RUN, never a result', () => {
  const run = syntheticRun();
  runCrossReview(run, config, { only: 'gemini', runner: () => ({ error: Object.assign(new Error('spawn'), { code: 'ENOENT' }) }) });
  const result = read(run, 'gemini.json');
  assert.equal(result.status, 'NOT_RUN');
  assert.equal(result.findings, undefined);
});

test('a timeout or non-zero exit is NOT_RUN with the reason', () => {
  const run = syntheticRun();
  runCrossReview(run, config, { only: 'codex', runner: () => ({ error: Object.assign(new Error('t'), { code: 'ETIMEDOUT' }) }) });
  assert.match(read(run, 'codex.json').reason, /timed out/);
  runCrossReview(run, config, { only: 'codex', runner: () => ({ status: 2, stdout: '' }) });
  assert.match(read(run, 'codex.json').reason, /status 2/);
});

test('a reply without valid JSON, or citing an unapproved case, is INVALID_REPLY', () => {
  const run = syntheticRun();
  runCrossReview(run, config, { only: 'codex', runner: () => ({ status: 0, stdout: 'no json here' }) });
  assert.equal(read(run, 'codex.json').status, 'INVALID_REPLY');
  runCrossReview(run, config, { only: 'codex', runner: reply([{ case: 'TC-03', type: 'other', severity: 'low', text: 'x' }]) });
  assert.equal(read(run, 'codex.json').status, 'INVALID_REPLY');
});

test('dry run writes nothing; an unapproved run is refused', () => {
  const run = syntheticRun();
  let printed = '';
  runCrossReview(run, config, { dryRun: true, print: (text) => { printed = text; } });
  assert.match(printed, /TC-02/);
  assert.equal(existsSync(join(run, 'cross-review')), false);
  writeFileSync(join(run, 'APPROVAL.json'), JSON.stringify({ decision: 'rejected', approvedCases: [] }));
  assert.throws(() => runCrossReview(run, config, { runner: reply([]) }), /approved run/);
});

test('an answer wrapped in a CLI envelope ({ status, response }) is unwrapped', () => {
  const run = syntheticRun();
  const inner = JSON.stringify({ findings: [{ case: 'TC-01', type: 'other', severity: 'low', text: 'ok' }], verdict: 'ready' });
  runCrossReview(run, config, { only: 'gemini', runner: () => ({ status: 0, stdout: JSON.stringify({ status: 'SUCCESS', response: inner }) }) });
  const result = read(run, 'gemini.json');
  assert.equal(result.status, 'OK');
  assert.equal(result.verdict, 'ready');
});

test('cross-review waits for execution, and the prompt carries the acceptance criterion text', () => {
  const run = syntheticRun();
  let printed = '';
  runCrossReview(run, config, { dryRun: true, print: (text) => { printed = text; } });
  assert.match(printed, /AC-ONE-TEXT/);
  writeFileSync(join(run, 'results.json.bak'), readFileSync(join(run, 'results.json')));
  rmSync(join(run, 'results.json'));
  assert.throws(() => runCrossReview(run, config, { runner: reply([]) }), /after execution/);
});
